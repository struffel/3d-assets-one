import { afterEach, describe, expect, test } from "bun:test";
import { AssetType } from "../src/asset/asset-type.ts";
import { noEmotionHdrs } from "../src/scrapers/noemotionhdrs.ts";
import { rawCatalog } from "../src/scrapers/rawcatalog.ts";
import { locationTextures } from "../src/scrapers/location-textures.ts";
import { lightbeans } from "../src/scrapers/lightbeans.ts";
import type { Candidate } from "../src/scrapers/shared.ts";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function mockPages(pages: Record<string, string>): string[] {
  const calls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push(url);
    expect(new URL(url).protocol).toBe("https:");
    expect(init?.redirect).toBe("error");
    if (!(url in pages)) throw new Error(`Unexpected fetch: ${url}`);
    return new Response(pages[url], { status: 200 });
  }) as typeof fetch;
  return calls;
}

async function collect(items: AsyncGenerator<Candidate>): Promise<Candidate[]> {
  const result: Candidate[] = [];
  for await (const item of items) result.push(item);
  return result;
}

describe("special creator adapters", () => {
  test("rejects malformed feeds rather than reporting empty success", async () => {
    mockPages({
      "https://rawcatalog.com/freeset.xml": "<html>Unavailable</html>",
      "https://locationtextures.com/panoramas/free-panoramas/?page=1": "<html>Unavailable</html>",
      "https://lightbeans.com/sitemap.xml": "<html>Unavailable</html>",
    });
    await expect(collect(rawCatalog())).rejects.toThrow("invalid feed");
    await expect(collect(locationTextures())).rejects.toThrow("unrecognized index page");
    await expect(collect(lightbeans())).rejects.toThrow("invalid sitemap");
  });
  test("NoEmotion uses the legacy curated names and HTTPS pages and previews", async () => {
    const calls = mockPages({});
    const assets = await collect(noEmotionHdrs());
    expect(assets[0]).toEqual({
      key: "https://noemotionhdrs.net/hdrday.html#:~:text=06%2D07%5FDay%5FH",
      url: "https://noemotionhdrs.net/hdrday.html#:~:text=06%2D07%5FDay%5FH",
      title: "06-07_Day_H", tags: ["Sky", "Day"], type: AssetType.Hdri,
      image: "https://noemotionhdrs.net/Previews/772x386/Day/06-07_Day_H.jpg",
    });
    expect(assets.find((asset) => asset.title === "04-07_Fila_lnter")?.tags).toEqual(["Sky", "Night"]);
    expect(assets.at(-1)?.title).toBe("11-13_Forest_D");
    expect(assets).toHaveLength(150);
    expect(assets.filter((asset) => asset.title === "04-12_Sun_A")).toHaveLength(1);
    expect(assets.every((asset) => asset.url.startsWith("https://") && asset.image.startsWith("https://"))).toBe(true);
    expect(calls).toEqual([]);
  });

  test("Raw Catalog parses each nested XML category in legacy order", async () => {
    const calls = mockPages({ "https://rawcatalog.com/freeset.xml": `<?xml version="1.0"?>
      <freeset><models><lowpoly><file><url>https://rawcatalog.com/model</url><name>Model &amp; Object</name><cover>/model.png</cover><tags><tag>Art</tag><tag>3D</tag></tags></file></lowpoly></models>
      <blueprints><file><url>https://rawcatalog.com/blueprint</url><name>Plan</name><cover>https://rawcatalog.com/p.png</cover><tags><tag>Drawing</tag></tags></file></blueprints>
      <materials><category><file><url>https://rawcatalog.com/stone</url><name>Stone</name><cover>/s.png</cover><tags><tag>Rock</tag></tags></file></category></materials>
      <atlases><file><url>https://rawcatalog.com/leaves</url><name>Leaves</name><cover>/l.png</cover><tags/></file>
      <file><url>http://rawcatalog.com/insecure</url><name>No</name><cover>/bad.png</cover></file></atlases></freeset>` });
    const assets = await collect(rawCatalog());
    expect(assets.map((asset) => [asset.title, asset.type])).toEqual([
      ["Plan", AssetType.Other], ["Stone", AssetType.PbrMaterial], ["Leaves", AssetType.PbrMaterial], ["Model & Object", AssetType.Model3d],
    ]);
    expect(assets[3]?.tags).toEqual(["Art", "3D"]);
    expect(assets[3]?.image).toBe("https://rawcatalog.com/model.png");
    expect(calls).toEqual(["https://rawcatalog.com/freeset.xml"]);
  });

  test("Location Textures fetches detail tags and paginates until empty", async () => {
    const base = "https://locationtextures.com/panoramas/free-panoramas/?page=";
    const calls = mockPages({
      [`${base}1`]: `<div id="product-category"><a class="pack-link" href="/panoramas/sky/"><img class="pack-link-img" title="Blue Sky 01" data-src="/img/sky.jpg"></a></div>`,
      "https://locationtextures.com/panoramas/sky/": `<section><a href="/search/?tag=Clouds">Clouds</a><a href="/other">ignored</a></section>`,
      [`${base}2`]: `<div id="product-category"><a class="pack-link" href="https://locationtextures.com/panoramas/night/"><img class="pack-link-img" title="Night-Sky" data-src="https://locationtextures.com/img/night.jpg"></a><a class="pack-link" href="http://example.com/unsafe"><img class="pack-link-img" title="No" data-src="/x.jpg"></a></div>`,
      "https://locationtextures.com/panoramas/night/": `<section><a href="?tag=Stars">Stars</a></section>`,
      [`${base}3`]: `<div id="product-category"></div>`,
    });
    const assets = await collect(locationTextures());
    expect(assets.map((a) => a.tags)).toEqual([["Blue", "Sky", "01", "Clouds"], ["Night", "Sky", "Stars"]]);
    expect(assets[0]?.image).toBe("https://locationtextures.com/img/sky.jpg");
    expect(assets.every((asset) => asset.type === AssetType.Hdri && asset.key === asset.url)).toBe(true);
    expect(calls).toEqual([`${base}1`, "https://locationtextures.com/panoramas/sky/", `${base}2`, "https://locationtextures.com/panoramas/night/", `${base}3`]);
  });

  test("Location Textures stops when the upstream repeats a page", async () => {
    const base = "https://locationtextures.com/panoramas/free-panoramas/?page=";
    const html = `<div id="product-category"><a class="pack-link" href="/sky"><img class="pack-link-img" title="Sky" data-src="/sky.jpg"></a></div>`;
    const calls = mockPages({ [`${base}1`]: html, [`${base}2`]: html, "https://locationtextures.com/sky": "<section></section>" });
    expect(await collect(locationTextures())).toHaveLength(1);
    expect(calls).toEqual([`${base}1`, "https://locationtextures.com/sky", `${base}2`]);
  });

  test("skips already-indexed Lightbeans pages", async () => {
    const calls = mockPages({
      "https://lightbeans.com/sitemap.xml": `<urlset><url><loc>https://lightbeans.com/en/texture/old</loc></url><url><loc>https://lightbeans.com/en/texture/new</loc></url></urlset>`,
      "https://lightbeans.com/en/texture/new": `<meta property="og:title" content="New"><meta property="og:image" content="/new.jpg">`,
    });
    expect((await collect(lightbeans(async (key) => key.endsWith("/old")))).map((asset) => asset.title)).toEqual(["New"]);
    expect(calls).toEqual(["https://lightbeans.com/sitemap.xml", "https://lightbeans.com/en/texture/new"]);
  });

  test("Lightbeans selects only HTTPS English texture sitemap entries and reads OG tags", async () => {
    const calls = mockPages({
      "https://lightbeans.com/sitemap.xml": `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <url><loc>https://lightbeans.com/en/texture/stone</loc></url><url><loc>https://lightbeans.com/fr/texture/stone</loc></url>
        <url><loc>http://lightbeans.com/en/texture/unsafe</loc></url><url><loc>https://evil.example/lightbeans.com/en/texture/unsafe</loc></url>
        <url><loc>https://lightbeans.com/en/texture/stone</loc></url><url><loc>https://lightbeans.com/en/texture/wood</loc></url></urlset>`,
      "https://lightbeans.com/en/texture/stone": `<meta property="og:title" content="Stone from Earth | Lightbeans"><meta property="og:image" content="https://images.example/dynamic-rectangle-image/stone.jpg">`,
      "https://lightbeans.com/en/texture/wood": `<meta name="og:title" content="Wood - Oak | Lightbeans"><meta name="og:image" content="/dynamic-rectangle-image/wood.jpg">`,
    });
    const assets = await collect(lightbeans());
    expect(assets).toHaveLength(2);
    expect(assets[0]).toEqual({ key: "https://lightbeans.com/en/texture/stone", url: "https://lightbeans.com/en/texture/stone",
      title: "Stone from Earth", tags: ["Stone", "Earth"], type: AssetType.PbrMaterial,
      image: "https://images.example/dynamic-square-image/stone.jpg" });
    expect(assets[1]?.tags).toEqual(["Wood", "Oak"]);
    expect(assets[1]?.image).toBe("https://lightbeans.com/dynamic-square-image/wood.jpg");
    expect(calls).toEqual(["https://lightbeans.com/sitemap.xml", "https://lightbeans.com/en/texture/stone", "https://lightbeans.com/en/texture/wood"]);
  });
});