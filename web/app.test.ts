import { beforeAll, afterAll, describe, expect, test } from "bun:test";
process.env.DB_URL = "file::memory:";
const { app } = await import("./index.tsx");
const { db, migrate } = await import("./db.ts");
const { normalizeTags } = await import("./scraper.ts");

beforeAll(async () => {
  await migrate();
  await migrate(); // Startup migrations must be safe to repeat.
  for (let i = 1; i <= 50; i++) {
    await db.execute({ sql: "INSERT INTO Asset (id, creatorGivenId, creatorId, url, title, typeId, thumbnail, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      args: [i, String(i), i === 1 ? 2 : 1, `https://example.com/${i}`, i === 1 ? "Blue sky" : `Stone ${i}`, i === 1 ? 4 : 1, `test/${i}.png`, "2024-01-01"] });
    await db.execute({ sql: "INSERT INTO Tag (assetId, tag) VALUES (?, ?)", args: [i, i === 1 ? "sky" : "stone"] });
    if (i === 1) await db.execute("INSERT INTO Tag (assetId, tag) VALUES (1, 'blue')");
  }
});
afterAll(() => { db.close(); });

describe("catalog", () => {
  test("normalizes tags consistently", () => expect(normalizeTags(["Blue Sky", "blue-sky", "Café"])).toEqual(["blue", "sky", "café"]));
  test("renders the page and stable next-page link", async () => {
    const response = await app.request("/");
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain("Free 3D assets");
    expect(html).toContain("offset=48");
  });
  test("returns only the fragment for HTMX", async () => {
    const response = await app.request("/?q=blue+sky&type=hdri&creator=polyhaven", { headers: { "HX-Request": "true" } });
    const html = await response.text();
    expect(html).toContain("Blue sky");
    expect(html).not.toContain("<html");
    expect(html).not.toContain("Stone 2");
  });
  test("filters tags with AND semantics and paginates API", async () => {
    const response = await app.request("/api/v2/assets?q=blue+stone");
    expect((await response.json() as { assets: unknown[] }).assets).toHaveLength(0);
    const matches = await (await app.request("/api/v2/assets?q=blue+sky")).json() as { assets: unknown[] };
    expect(matches.assets).toHaveLength(1);
    const page = await (await app.request("/api/v2/assets?offset=48")).json() as { assets: unknown[]; nextOffset: number | null };
    expect(page.assets).toHaveLength(2);
    expect(page.nextOffset).toBeNull();
  });
  test("preserves repeated filters in pagination and supports popularity sorting", async () => {
    const response = await app.request("/?creator=ambientcg&creator=polyhaven&type=hdri&type=pbr-material&sort=popular");
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain("creator=ambientcg&amp;creator=polyhaven");
    expect(html).toContain("type=hdri&amp;type=pbr-material");
    expect(html).toContain("sort=popular&amp;offset=48");
  });
  test("tracks redirects and rejects invalid ids", async () => {
    const response = await app.request("/go/1");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.com/1");
    expect(Number((await db.execute("SELECT clicks FROM Asset WHERE id = 1")).rows[0]!.clicks)).toBe(1);
    expect((await app.request("/go/1evil")).status).toBe(404);
    expect((await app.request("/go/999")).status).toBe(404);
  });
});