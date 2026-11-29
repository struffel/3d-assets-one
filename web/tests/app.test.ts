import { beforeAll, afterAll, describe, expect, test } from "bun:test";
process.env.DB_URL = "file::memory:";
const { app } = await import("../src/index.tsx");
const { db, migrate } = await import("../src/db.ts");
const { normalizeTags } = await import("../src/scraper.ts");
const { scrapeCreator } = await import("../src/scraper.ts");
const { creatorBySlug } = await import("../src/creator/creator.ts");
const { creators } = await import("../src/creator/creator.ts");
const { adapters } = await import("../src/scrapers/index.ts");
const savedAdminPassword = process.env.ADMIN_PASSWORD;

beforeAll(async () => {
  // Simulate the pre-admin schema of an existing installation.
  await db.batch([
    `CREATE TABLE Asset (id INTEGER PRIMARY KEY AUTOINCREMENT, creatorGivenId TEXT NOT NULL, creatorId INTEGER NOT NULL,
      url TEXT NOT NULL UNIQUE, title TEXT NOT NULL, typeId INTEGER NOT NULL, thumbnail TEXT NOT NULL,
      date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, clicks INTEGER NOT NULL DEFAULT 0, state INTEGER NOT NULL DEFAULT 1,
      UNIQUE (creatorId, creatorGivenId))`,
    `CREATE TABLE ScrapeStatus (creatorId INTEGER PRIMARY KEY, lastChecked TEXT, lastSuccess TEXT, lastError TEXT, added INTEGER NOT NULL DEFAULT 0)`,
    "INSERT INTO ScrapeStatus (creatorId, lastChecked, lastSuccess, lastError) VALUES (3, '2024-01-03', '2024-01-01', 'upstream error')",
  ], "write");
  await migrate();
  await migrate(); // Startup migrations must be safe to repeat.
  for (let i = 1; i <= 50; i++) {
    await db.execute({ sql: "INSERT INTO Asset (id, creatorGivenId, creatorId, url, title, typeId, thumbnail, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      args: [i, String(i), i === 1 ? 2 : 1, `https://example.com/${i}`, i === 1 ? "Blue sky" : `Stone ${i}`, i === 1 ? 4 : 1, `test/${i}.png`, "2024-01-01"] });
    await db.execute({ sql: "INSERT INTO Tag (assetId, tag) VALUES (?, ?)", args: [i, i === 1 ? "sky" : "stone"] });
    if (i === 1) await db.execute("INSERT INTO Tag (assetId, tag) VALUES (1, 'blue')");
  }
});
afterAll(() => { if (savedAdminPassword === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = savedAdminPassword; db.close(); });

describe("catalog", () => {
  test("normalizes tags consistently", () => expect(normalizeTags(["Blue Sky", "blue-sky", "Café"])).toEqual(["blue", "sky", "café"]));
  test("registers every supported creator", () => {
    expect(creators.every((creator) => creator.supported && typeof adapters[creator.slug] === "function")).toBe(true);
    expect(Object.keys(adapters).sort()).toEqual(creators.map((creator) => creator.slug).sort());
  });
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
    expect(creators).not.toContain("Not yet indexed by this version");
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

describe("admin", () => {
  const password = "integration-test-password";
  const auth = `Basic ${btoa(`admin:${password}`)}`;
  const headers = { Authorization: auth, "HX-Request": "true" };
  beforeAll(() => { process.env.ADMIN_PASSWORD = password; });

  async function token(): Promise<string> {
    const response = await app.request("/admin/editor?id%5B%5D=1", { headers: { Authorization: auth } });
    const html = await response.text();
    const found = html.match(/name="csrf" value="([a-f0-9]+)"/);
    if (!found?.[1]) throw new Error("Missing CSRF token");
    return found[1];
  }
  async function submit(values: Record<string, string>, extraHeaders: Record<string, string> = {}) {
    return app.request("/admin/editor/update", { method: "POST", headers: { ...headers, ...extraHeaders, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(values).toString() });
  }
  const baseValues = (csrf: string) => ({ csrf, id: "1", title: "Blue sky", url: "https://example.com/1", date: "2024-01-01T00:00:00", status: "1", type: "4", tagString: "blue sky" });

  test("fails closed and requires credentials on every admin route", async () => {
    delete process.env.ADMIN_PASSWORD;
    expect((await app.request("/admin/editor", { headers: { Authorization: auth } })).status).toBe(503);
    process.env.ADMIN_PASSWORD = password;
    for (const path of ["/admin", "/admin/", "/admin/availability", "/admin/editor", "/admin/editor/update"]) {
      const response = await app.request(path);
      expect(response.status).toBe(401);
      expect(response.headers.get("www-authenticate")).toContain("Basic");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect((await app.request("/admin/editor", { headers: { Authorization: `Basic ${btoa("admin:wrong")}` } })).status).toBe(401);
    expect((await app.request("/admin/editor", { headers: { Authorization: `Basic ${btoa(`other:${password}`)}` } })).status).toBe(401);
    expect((await app.request("/admin/editor", { headers: { Authorization: "Basic !!!" } })).status).toBe(401);
    expect((await app.request("/admin/editor/update", { method: "POST", body: "id=1" })).status).toBe(401);
    expect((await app.request("/admin/logs", { headers: { Authorization: auth } })).status).toBe(404);
    expect((await app.request("/admin/phpinfo", { headers: { Authorization: auth } })).status).toBe(404);
  });
  test("migrates existing schema and displays existing availability", async () => {
    expect((await db.execute("PRAGMA table_info(Asset)")).rows.some((row) => row.name === "lastSuccessfulValidation")).toBe(true);
    const response = await app.request("/admin/availability", { headers: { Authorization: auth } });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain("Share Textures");
    expect(html).toContain("2024-01-03");
    expect(html).toContain("2024-01-01");
    expect(Number((await db.execute("SELECT failedAttempts FROM CreatorAvailability WHERE creatorId = 3")).rows[0]!.failedAttempts)).toBe(1);
    expect(html).not.toContain("PHP Info");
  });
  test("filters the editor and serves sortable HTMX fragments", async () => {
    const response = await app.request("/admin/editor?creator%5B%5D=polyhaven&id%5B%5D=1&status=1&sort=most-tagged", { headers });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain("Blue sky");
    expect(html).not.toContain("Stone 2");
    expect(html).not.toContain("<html");
    for (const sort of ["popular", "latest", "oldest", "random", "most-clicked", "least-clicked", "most-tagged", "least-tagged", "oldest-validation-success", "latest-validation-success"]) {
      expect((await app.request(`/admin/editor?sort=${sort}`, { headers })).status).toBe(200);
    }
  });
  test("rejects CSRF, invalid input and duplicate URLs without modifying data", async () => {
    const csrf = await token();
    expect((await submit({ ...baseValues(csrf), csrf: "wrong", title: "bad" })).status).toBe(403);
    expect((await submit({ ...baseValues(csrf), title: "bad" }, { "Sec-Fetch-Site": "cross-site" })).status).toBe(403);
    expect((await submit({ ...baseValues(csrf), url: "javascript:alert(1)" })).status).toBe(400);
    expect((await submit({ ...baseValues(csrf), date: "2024-02-31T12:00" })).status).toBe(400);
    expect((await submit({ ...baseValues(csrf), status: "7" })).status).toBe(400);
    expect((await submit({ ...baseValues(csrf), tagString: "x".repeat(17000) })).status).toBe(413);
    expect((await submit({ ...baseValues(csrf), id: "999" })).status).toBe(404);
    expect((await submit({ ...baseValues(csrf), title: "Duplicate", url: "https://example.com/2" })).status).toBe(409);
    const row = (await db.execute("SELECT title, state FROM Asset WHERE id = 1")).rows[0]!;
    expect(row.title).toBe("Blue sky");
    expect(Number(row.state)).toBe(1);
    expect((await db.execute("SELECT tag FROM Tag WHERE assetId=1 ORDER BY tag")).rows.map((r) => r.tag)).toEqual(["blue", "sky"]);
  });
  test("updates fields and tags atomically, escapes HTML, and hides inactive assets", async () => {
    const csrf = await token();
    const result = await submit({ ...baseValues(csrf), title: "<script>alert(1)</script>", status: "-1", type: "2", tagString: "Wood, WOOD café" });
    const html = await result.text();
    expect(result.status).toBe(200);
    expect(html).toContain("Updated!");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    const row = (await db.execute("SELECT title, state, typeId FROM Asset WHERE id=1")).rows[0]!;
    expect(row.title).toBe("<script>alert(1)</script>");
    expect(Number(row.state)).toBe(-1);
    expect(Number(row.typeId)).toBe(2);
    expect((await db.execute("SELECT tag FROM Tag WHERE assetId=1 ORDER BY tag")).rows.map((r) => r.tag)).toEqual(["café", "wood"]);
    expect((await (await app.request("/api/v2/assets?q=wood")).json() as { assets: unknown[] }).assets).toHaveLength(0);
    expect((await (await app.request("/admin/editor?status=-1", { headers })).text())).toContain("&lt;script&gt;");
  });
  test("tracks scraper failures and resets them on recovery", async () => {
    const creator = creatorBySlug("ambientcg")!;
    const previousFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () => { throw new Error("test upstream failure"); }) as unknown as typeof fetch;
      await expect(scrapeCreator(creator, 1)).rejects.toThrow("test upstream failure");
      await expect(scrapeCreator(creator, 1)).rejects.toThrow("test upstream failure");
      expect(Number((await db.execute("SELECT failedAttempts FROM CreatorAvailability WHERE creatorId=1")).rows[0]!.failedAttempts)).toBe(2);
      globalThis.fetch = (async () => new Response(JSON.stringify({ foundAssets: [], nextPageHttp: "" }), { status: 200 })) as unknown as typeof fetch;
      expect(await scrapeCreator(creator, 1)).toBe(0);
      const row = (await db.execute("SELECT lastChecked, lastAvailable, failedAttempts FROM CreatorAvailability WHERE creatorId=1")).rows[0]!;
      expect(Number(row.failedAttempts)).toBe(0);
      expect(row.lastChecked).toBeTruthy();
      expect(row.lastAvailable).toBeTruthy();
    } finally { globalThis.fetch = previousFetch; }
  });
});