import { Hono } from "hono";
import { serveStatic } from "hono/bun";
import { resolve } from "node:path";
import { Layout, SearchForm, AssetList, AboutSite, AboutCreators } from "./components.tsx";
import { assetQueryFromRequest, buildAssetQuerySql, buildCreatorCountSql } from "./asset/asset-query.ts";
import { db, migrate, runQuery } from "./db.ts";
import type { StoredAsset } from "./asset/asset.ts";
import { creators } from "./creator/creator.ts";
import { AssetType, assetTypeSlug, assetTypeTitle } from "./asset/asset-type.ts";
import { admin } from "./admin/index.tsx";

export const app = new Hono();
const publicDir = resolve(import.meta.dir, "../public");
app.get("/css/*", serveStatic({ root: publicDir }));
app.get("/static/*", serveStatic({ root: publicDir }));
app.get("/js/filters.js", serveStatic({ root: publicDir }));
app.get("/js/admin.js", serveStatic({ root: publicDir }));
app.get("/htmx.min.js", async (c) => c.body(await Bun.file(`${import.meta.dir}/../node_modules/htmx.org/dist/htmx.min.js`).text(), 200, { "Content-Type": "text/javascript; charset=utf-8" }));
app.get("/health", async (c) => { await runQuery("SELECT 1"); return c.json({ ok: true }); });
app.route("/admin", admin);
app.get("/", async (c) => {
  const query = assetQueryFromRequest(c);
  const { sql, params } = buildAssetQuerySql(query);
  const rows = await runQuery(sql, params);
  const countQuery = buildCreatorCountSql(query);
  const countRows = await runQuery(countQuery.sql, countQuery.params);
  const counts = Object.fromEntries(countRows.map((row) => [Number(row.creatorId), Number(row.count)]));
  const totalRows = await runQuery("SELECT COUNT(*) AS count, COUNT(DISTINCT creatorId) AS sources FROM Asset WHERE state = 1");
  const total = Number(totalRows[0]?.count ?? 0);
  const sourceCount = Number(totalRows[0]?.sources ?? 0);
  const assets = rows.slice(0, query.limit).map((row) => ({ id: Number(row.id), title: String(row.title), url: String(row.url), typeId: Number(row.typeId), creatorId: Number(row.creatorId), thumbnail: String(row.thumbnail), date: String(row.date), clicks: Number(row.clicks) } as StoredAsset));
  let nextUrl: string | undefined;
  if (rows.length > query.limit) {
    const params = new URL(c.req.url).searchParams;
    params.set("offset", String(query.offset + query.limit));
    nextUrl = `/?${params}`;
  }
  const list = <AssetList assets={assets} nextUrl={nextUrl} query={query} counts={counts} total={total} sourceCount={sourceCount} updateCounts={c.req.header("HX-Request") === "true" && query.offset === 0} />;
  if (c.req.header("HX-Request") === "true") return c.html(list);
  return c.html(<Layout page="index"><SearchForm query={query} counts={counts} /><main id="results">{list}</main></Layout>);
});
app.get("/go/:id", async (c) => {
  const id = c.req.param("id");
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id))) return c.notFound();
  const rows = await runQuery("UPDATE Asset SET clicks = clicks + 1 WHERE id = ? AND state = 1 RETURNING url", [Number(id)]);
  if (!rows.length) return c.notFound();
  const url = String(rows[0]!.url);
  if (!/^https?:\/\//i.test(url)) return c.notFound();
  return c.redirect(url, 302);
});
app.get("/about-site", (c) => c.html(<AboutSite />));
app.get("/about-creators", (c) => c.html(<AboutCreators />));
app.get("/api/v2/creators", (c) => c.json(creators));
app.get("/api/v2/types", (c) => c.json(Object.values(AssetType).map((id) => ({ id, slug: assetTypeSlug(id), title: assetTypeTitle(id) }))));
app.get("/api/v2/assets", async (c) => {
  const query = assetQueryFromRequest(c);
  const { sql, params } = buildAssetQuerySql(query);
  const rows = await runQuery(sql, params);
  return c.json({ assets: rows.slice(0, query.limit), nextOffset: rows.length > query.limit ? query.offset + query.limit : null });
});

if (import.meta.main) {
  await migrate();
  const server = Bun.serve({ port: Number(process.env.PORT ?? 7000), hostname: "0.0.0.0", fetch: app.fetch });
  console.log(`Listening on port ${server.port}`);
}