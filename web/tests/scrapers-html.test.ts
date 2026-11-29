import { afterEach, describe, expect, test } from "bun:test";
import { AssetType } from "../src/asset/asset-type.ts";
import { cgBookcase } from "../src/scrapers/cgbookcase.ts";
import { poliigon } from "../src/scrapers/poliigon.ts";
import { cgMood } from "../src/scrapers/cgmood.ts";
import { threeDScans } from "../src/scrapers/three-d-scans.ts";
import type { Candidate } from "../src/scrapers/shared.ts";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function mockPages(pages: Record<string, string | number>): string[] {
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push(url);
    const body = pages[url];
    if (body === undefined) throw new Error(`Unexpected fetch ${url}`);
    return typeof body === "number" ? new Response("error", { status: body }) : new Response(body);
  }) as typeof fetch;
  return calls;
}

async function collect(generator: AsyncGenerator<Candidate>): Promise<Candidate[]> {
  const result: Candidate[] = [];
  for await (const candidate of generator) result.push(candidate);
  return result;
}

function texMeta(type: string, title = "Birch Bark") {
  return `<meta name="tex1:name" content="${title}"><meta name="tex1:release-date" content="2026-01-01">
    <meta name="tex1:tags" content=" wood, bark, ,tree "><meta name="tex1:type" content="${type}">
    <meta name="tex1:preview-image" content="http://cdn.example/preview.jpg">`;
}

function box(path: string, title: string) {
  return `<div class="asset-box__item-inner"><a class="asset-box__item-link" href="${path}">
    <img src="//cdn.example/preview.jpg"><span class="asset-box__item-title-name">${title}</span></a></div>`;
}

function product(path: string, title: string) {
  return `<div class="product"><img data-product-url="${path}" data-product-title="${title}" src="/images/product.jpg"></div>`;
}

function scan(path: string, title: string) {
  return `<article><a href="${path}" title="${title}"><img class="frontPageImg notLoaded" src="http://threedscans.com/images/a.jpg"></a></article>`;
}

describe("CG Bookcase", () => {
  test("reads the index once, deduplicates links and extracts TEX1 metadata", async () => {
    const index = "https://www.cgbookcase.com/textures/";
    const item = "https://www.cgbookcase.com/textures/birch?source=3dassets.one";
    const calls = mockPages({ [index]: '<a href="/textures/birch"></a><a href="/textures/birch"></a><a href="/textures/"></a><a href="https://other.example/textures/no"></a>', [item]: texMeta("pbr-scanned") });
    expect(await collect(cgBookcase())).toEqual([{ key: item, url: item, title: "Birch Bark", tags: ["wood", "bark", "tree"], type: AssetType.PbrMaterial, image: "https://cdn.example/preview.jpg" }]);
    expect(calls).toEqual([index, item]);
  });

  test("maps every legacy TEX1 category and unknown types", async () => {
    const types = ["pbr-procedural", "pbr-approximated", "pbr-multiangle", "pbr-stereo", "sbsar-procedural", "hdri-real", "3d-modeled", "3d-scanned", "3d-models", "unknown"];
    const pages: Record<string, string> = { "https://www.cgbookcase.com/textures/": types.map((_, i) => `<a href="/textures/${i}"></a>`).join("") };
    types.forEach((type, i) => { pages[`https://www.cgbookcase.com/textures/${i}?source=3dassets.one`] = texMeta(type); });
    mockPages(pages);
    expect((await collect(cgBookcase())).map((asset) => asset.type)).toEqual([1, 1, 1, 1, 3, 4, 2, 2, 2, 0]);
  });

  test("rejects malformed index and incomplete detail metadata", async () => {
    mockPages({ "https://www.cgbookcase.com/textures/": "<html>blocked</html>" });
    await expect(collect(cgBookcase())).rejects.toThrow("no texture links");
    mockPages({ "https://www.cgbookcase.com/textures/": '<a href="/textures/x"></a>', "https://www.cgbookcase.com/textures/x?source=3dassets.one": texMeta("hdri-real").replace(/<meta name="tex1:release-date"[^>]*>/, "") });
    await expect(collect(cgBookcase())).rejects.toThrow("missing TEX1 metadata");
  });

  test("fetches detail pages lazily and rejects non-HTTP thumbnail URLs", async () => {
    const root = "https://www.cgbookcase.com/textures/";
    const first = "https://www.cgbookcase.com/textures/a?source=3dassets.one";
    const calls = mockPages({ [root]: '<a href="/textures/a"></a><a href="/textures/b"></a>', [first]: texMeta("pbr-scanned") });
    const iterator = cgBookcase();
    expect((await iterator.next()).value?.title).toBe("Birch Bark");
    await iterator.return(undefined);
    expect(calls).toEqual([root, first]);
    mockPages({ [root]: '<a href="/textures/a"></a>', [first]: texMeta("pbr-scanned").replace("http://cdn.example/preview.jpg", "javascript:alert(1)") });
    await expect(collect(cgBookcase())).rejects.toThrow("invalid URL");
  });
});

describe("Poliigon", () => {
  test("paginates free assets, maps types and deduplicates by last path segment", async () => {
    const root = "https://www.poliigon.com/free?sort=newest&page=";
    const calls = mockPages({ [root + 1]: box("/texture/stone/100", "Old Stone, Wall") + box("/model/chair/200", "Chair"), [root + 2]: box("/texture/new-slug/100", "Duplicate") + box("/hdri/sky/300", "Clear Sky"), [root + 3]: '<div class="search-results">No results</div>' });
    const assets = await collect(poliigon());
    expect(assets.map((a) => [a.key, a.type])).toEqual([["100", 1], ["200", 2], ["300", 4]]);
    expect(assets[0]).toEqual({ key: "100", url: "https://www.poliigon.com/texture/stone/100", title: "Old Stone, Wall", tags: ["Old", "Stone", "Wall"], type: 1, image: "https://cdn.example/preview.jpg" });
    expect(calls).toEqual([root + 1, root + 2, root + 3]);
  });

  test("rejects unknown types, malformed cards and unrecognised responses", async () => {
    const page = "https://www.poliigon.com/free?sort=newest&page=1";
    mockPages({ [page]: box("/brush/x", "Brush") });
    await expect(collect(poliigon())).rejects.toThrow("unknown asset type");
    mockPages({ [page]: '<div class="asset-box__item-inner"></div>' });
    await expect(collect(poliigon())).rejects.toThrow("missing URL");
    mockPages({ [page]: "<html><body>Access denied</body></html>" });
    await expect(collect(poliigon())).rejects.toThrow("unrecognised");
  });

  test("detects a repeated page rather than looping", async () => {
    const root = "https://www.poliigon.com/free?sort=newest&page=";
    mockPages({ [root + 1]: box("/model/chair/200", "Chair"), [root + 2]: box("/model/chair/200", "Chair") });
    await expect(collect(poliigon())).rejects.toThrow("repeated asset page");
  });

  test("enforces the legacy page-19 safety limit without silently truncating", async () => {
    const root = "https://www.poliigon.com/free?sort=newest&page=";
    const pages: Record<string, string> = {};
    for (let page = 1; page < 20; page++) pages[root + page] = box(`/model/chair/${page}`, `Chair ${page}`);
    const calls = mockPages(pages);
    await expect(collect(poliigon())).rejects.toThrow("pagination safety limit");
    expect(calls).toHaveLength(19);
  });
});

describe("CGMood", () => {
  test("paginates past unsupported categories and extracts product data", async () => {
    const root = "https://cgmood.com/free?page=";
    const calls = mockPages({ [root + 1]: product("/brush/one", "Brush"), [root + 2]: product("http://cgmood.com/3d-model/one", "Blue chair (01)") + product("/material/wood", "Wood-Oak"), [root + 3]: '<div class="products">No products</div>' });
    const assets = await collect(cgMood());
    expect(assets).toEqual([
      { key: "https://cgmood.com/3d-model/one", url: "https://cgmood.com/3d-model/one", title: "Blue chair (01)", tags: ["Blue", "chair", "01"], type: 2, image: "https://cgmood.com/images/product.jpg" },
      { key: "https://cgmood.com/material/wood", url: "https://cgmood.com/material/wood", title: "Wood-Oak", tags: ["Wood", "Oak"], type: 1, image: "https://cgmood.com/images/product.jpg" },
    ]);
    expect(calls).toEqual([root + 1, root + 2, root + 3]);
  });

  test("detects repeated pages and missing product metadata", async () => {
    const root = "https://cgmood.com/free?page=";
    mockPages({ [root + 1]: product("/3d-model/x", "X"), [root + 2]: product("/3d-model/x", "X") });
    await expect(collect(cgMood())).rejects.toThrow("repeated product page");
    mockPages({ [root + 1]: '<div class="product"><img src="/x"></div>' });
    await expect(collect(cgMood())).rejects.toThrow("missing product URL");
    mockPages({ [root + 1]: "<html><body>Access denied</body></html>" });
    await expect(collect(cgMood())).rejects.toThrow("unrecognised");
  });

  test("accepts an explicit empty result and propagates HTTP failures", async () => {
    const page = "https://cgmood.com/free?page=1";
    mockPages({ [page]: "<main>No products found</main>" });
    expect(await collect(cgMood())).toEqual([]);
    mockPages({ [page]: 403 });
    await expect(collect(cgMood())).rejects.toThrow("HTTP 403");
  });
});

describe("Three D Scans", () => {
  test("follows pages until the WordPress 404 and extracts sculpture tags", async () => {
    const root = "https://threedscans.com/page/";
    const calls = mockPages({ [root + 1]: scan("/museum/siren/", "Siren &amp; Centaur"), [root + 2]: scan("http://threedscans.com/museum/statue/", "Second statue"), [root + 3]: 404 });
    const assets = await collect(threeDScans());
    expect(assets[0]).toEqual({ key: "https://threedscans.com/museum/siren/", url: "https://threedscans.com/museum/siren/", title: "Siren & Centaur", tags: ["Siren", "Centaur", "statue", "sculpture"], type: 2, image: "https://threedscans.com/images/a.jpg" });
    expect(assets[1]?.url).toBe("https://threedscans.com/museum/statue/");
    expect(calls).toEqual([root + 1, root + 2, root + 3]);
  });

  test("does not mistake malformed pages or a first-page 404 for the end", async () => {
    const root = "https://threedscans.com/page/";
    mockPages({ [root + 1]: 404 });
    await expect(collect(threeDScans())).rejects.toThrow("HTTP 404");
    mockPages({ [root + 1]: scan("/museum/x", "X"), [root + 2]: '<article><a href="/x">Changed markup</a></article>' });
    await expect(collect(threeDScans())).rejects.toThrow("unrecognised");
  });
});