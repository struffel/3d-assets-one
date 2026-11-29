import { beforeAll, afterAll, describe, expect, test } from "bun:test";
process.env.DB_URL = "file::memory:";
const { app } = await import("../src/index.tsx");
const { db, migrate } = await import("../src/db.ts");
const { normalizeTags } = await import("../src/scraper.ts");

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
    expect(html).toContain("Welcome to");
    expect(html).toContain('id="asset-filters"');
    expect(html).toContain('class="asset-box"');
    expect(html).toContain('class="asset-name only-hover"');
    expect(html).toContain('href="/css/page/index.css"');
    expect(html).toContain('hx-trigger="intersect once"');
    expect(html).toContain("offset=48");
  });
  test("returns only the fragment for HTMX", async () => {
    const response = await app.request("/?q=blue+sky&type=hdri&creator=polyhaven", { headers: { "HX-Request": "true" } });
    const html = await response.text();
    expect(html).toContain("Blue sky");
    expect(html).toContain('hx-swap-oob="true"');
    expect(html).toContain('id="creator-count-2" data-count="1"');
    expect(html).not.toContain("<html");
    expect(html).not.toContain("Stone 2");
  });
  test("serves the project's own CSS, icons and filter script", async () => {
    const stylesheet = await app.request("/css/page/index.css");
    expect(stylesheet.status).toBe(200);
    expect(await stylesheet.text()).toBe(await Bun.file(new URL("../public/css/page/index.css", import.meta.url)).text());
    expect((await app.request("/static/creator/1.png")).headers.get("content-type")).toContain("image/png");
    expect((await app.request("/static/svg/scale-balance.svg")).status).toBe(200);
    expect((await app.request("/static/fonts/RedHatDisplay.ttf")).status).toBe(200);
    expect((await app.request("/static/fonts/RedHatText.ttf")).status).toBe(200);
    expect((await app.request("/js/filters.js")).status).toBe(200);
    expect((await app.request("/htmx.min.js")).status).toBe(200);
  });
  test("renders the original information page structure", async () => {
    const creators = await (await app.request("/about-creators")).text();
    expect(creators).toContain('class="creator-box"');
    expect(creators).toContain("Not yet indexed by this version");
    const about = await (await app.request("/about-site")).text();
    expect(about).toContain("What is 3Dassets.one?");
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