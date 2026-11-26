import { Hono } from "hono";
import { Header, SearchForm, AssetList } from "./components.tsx";
import type { StoredAsset } from "./asset.ts";
import { getAssets, insertDemoAsset, runQuery } from "./db.ts";
import { assetQueryFromRequest, buildAssetQuerySql } from "./asset-query.ts";

const app = new Hono();
app.get("/",  async (c) => {
   await insertDemoAsset("Paving Stones");
  const assets = await getAssets();
  return c.html(
    <>
      <Header siteName="3Dassets.one" />
      <SearchForm />
      <AssetList assets={assets} />
    </>
  );
});

app.get("/search", async (c) => {
  const query = assetQueryFromRequest(c);
  const { sql, params } = buildAssetQuerySql(query);
  const rows = await runQuery(sql, params);

  const assets = rows.map((r) => ({
    id: r.id as number,
    title: r.title as string,
    clicks: r.clicks as number,
  }));

  return c.html(<AssetList assets={assets} />);
});

app.get("/go/:id", (c) => {
  const id = parseInt(c.req.param("id")); // always a string — you'll parseInt() it yourself
  return c.text(`Would redirect for asset ${id}`);
});

const port = Number(Bun.env.PORT ?? 7000);
const server = Bun.serve({
  port: port,
  fetch: app.fetch,
});

console.log(`Listening on http://localhost:${server.port}`);