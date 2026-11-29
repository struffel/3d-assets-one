import { Hono } from "hono";
import { Layout, SearchForm, AssetList, AboutSite, AboutCreators } from "./components.tsx";
import { assetQueryFromRequest, buildAssetQuerySql } from "./asset-query.ts";
import { db, migrate, runQuery } from "./db.ts";
import type { StoredAsset } from "./asset.ts";
import { creators } from "./creators.ts";
import { AssetType, assetTypeSlug, assetTypeTitle } from "./asset-types.ts";

export const app = new Hono();
app.get("/style.css", async (c) => c.body(await Bun.file(`${import.meta.dir}/style.css`).text(), 200, { "Content-Type": "text/css; charset=utf-8" }));
app.get("/htmx.min.js", async (c) => c.body(await Bun.file(`${import.meta.dir}/node_modules/htmx.org/dist/htmx.min.js`).text(), 200, { "Content-Type": "text/javascript; charset=utf-8" }));
app.get("/health", async (c) => { await runQuery("SELECT 1"); return c.json({ ok: true }); });
app.get("/", async (c) => {
  const query = assetQueryFromRequest(c);
  const { sql, params } = buildAssetQuerySql(query);
  const rows = await runQuery(sql, params);
  const assets = rows.slice(0, query.limit).map((row) => ({ id: Number(row.id), title: String(row.title), url: String(row.url), typeId: Number(row.typeId), creatorId: Number(row.creatorId), thumbnail: String(row.thumbnail), date: String(row.date), clicks: Number(row.clicks) } as StoredAsset));
  let nextUrl: string | undefined;
  if (rows.length > query.limit) {
    const params = new URL(c.req.url).searchParams;
    params.set("offset", String(query.offset + query.limit));
    nextUrl = `/?${params}`;
  }
  const list = <AssetList assets={assets} nextUrl={nextUrl} />;
  if (c.req.header("HX-Request") === "true") return c.html(list);
  return c.html(<Layout><div class="page-layout"><SearchForm query={query} /><main id="results">{list}</main></div></Layout>);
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