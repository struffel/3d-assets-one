import { afterEach, describe, expect, test } from "bun:test";
import { AssetType } from "../src/asset/asset-type.ts";
import { pbrPx } from "../src/scrapers/pbr-px.ts";
import { gpuopenMatlib } from "../src/scrapers/gpuopen-matlib.ts";
import { texturesCom } from "../src/scrapers/textures-com.ts";
import { twinbru } from "../src/scrapers/twinbru.ts";
import type { Candidate } from "../src/scrapers/shared.ts";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function mockFetch(handler: (url: URL, init?: RequestInit) => unknown | Promise<unknown>) {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    expect(url.protocol).toBe("https:");
    return Response.json(await handler(url, init));
  }) as typeof fetch;
}

async function collect(generator: AsyncGenerator<Candidate>): Promise<Candidate[]> {
  const result: Candidate[] = [];
  for await (const candidate of generator) {
    expect(new URL(candidate.url).protocol).toBe("https:");
    expect(new URL(candidate.image).protocol).toBe("https:");
    result.push(candidate);
  }
  return result;
}

describe("PBRPX", () => {
  test("skips indexed details and continues to later pages", async () => {
    const requests: string[] = [];
    mockFetch((url, init) => {
      if (url.pathname.endsWith("getPmsg")) {
        const page = Number(url.searchParams.get("page_number"));
        requests.push(`page ${page}`);
        return { data: { totalPages: 2, data: [{ id: page }] } };
      }
      const id = JSON.parse(String(init?.body)).asset as string;
      requests.push(`asset ${id}`);
      return { data: [{ id: Number(id), ename: "Wood", zips: "Textures/Wood", img_url: "preview_360_360.png" }] };
    });
    const assets = await collect(pbrPx(async (key, url) => key === "1" && url.endsWith("asset=1")));
    expect(assets.map((asset) => asset.key)).toEqual(["2"]);
    expect(requests).toEqual(["page 1", "page 2", "asset 2"]);
  });
  test("paginates, validates details, maps types and selects the 360 preview", async () => {
    const requests: string[] = [];
    mockFetch((url, init) => {
      if (url.pathname.endsWith("getPmsg")) {
        const page = Number(url.searchParams.get("page_number"));
        requests.push(`page ${page}`);
        return { errno: 0, data: { totalPages: 2, data: page === 1 ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }, { id: 4 }] } };
      }
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
      const id = JSON.parse(String(init?.body)).asset as string;
      requests.push(`asset ${id}`);
      if (id === "2") return { errno: 1, errmsg: "unavailable" };
      const zips = id === "1" ? "Textures/Wood" : id === "3" ? "HDRI/Sky" : "3D_Models/Chair";
      return { errno: 0, data: [{ id: Number(id), ename: `Asset-${id}`, zips, img_url: `first.webp+image_preview_360_360.webp` }] };
    });
    const assets = await collect(pbrPx());
    expect(assets.map((a) => a.type)).toEqual([AssetType.PbrMaterial, AssetType.Hdri, AssetType.Model3d]);
    expect(assets[0]).toEqual({ key: "1", url: "https://library.pbrpx.com/#/asset?asset=1", title: "Asset-1",
      tags: ["Asset", "1"], type: 1, image: "https://asset.pbrpx.com/image_preview_360_360.webp" });
    expect(requests).toEqual(["page 1", "asset 1", "asset 2", "page 2", "asset 3", "asset 4"]);
  });

  test("fails on malformed details and stops when pages repeat", async () => {
    let pages = 0;
    mockFetch((url) => url.pathname.endsWith("getPmsg") ? (++pages, { data: { data: [{ id: 1 }] } }) : { errno: 0, data: [] });
    expect(await collect(pbrPx())).toEqual([]);
    expect(pages).toBe(2);
    mockFetch((url) => url.pathname.endsWith("getPmsg") ? { data: { data: [{ id: 1 }] } } : { errno: 0, data: [{}] });
    await expect(collect(pbrPx())).rejects.toThrow("malformed asset details");
  });
});

describe("GPUOpen MaterialX", () => {
  test("follows pagination, filters TH and unpublished entries and caches tags", async () => {
    const requests: string[] = [];
    mockFetch((url) => {
      requests.push(url.pathname + url.search);
      if (url.pathname.startsWith("/api/tags/")) return { title: `Tag ${url.pathname.split("/").at(-1)}` };
      const offset = url.searchParams.get("offset");
      if (offset === "0") return { next: "http://api.matlib.gpuopen.com/api/materials/?offset=50", results: [
        { id: "ignored", title: "TH: tutorial", tags: [], renders_order: ["x"] },
        { id: "1", title: "Oak", status: "Published", tags: ["shared", "wood"], renders_order: ["render1"] },
      ] };
      return { next: null, results: [
        { id: "2", title: "Pine", tags: ["shared"], renders_order: ["render2"] },
        { id: "3", title: "Draft", status: "Draft", tags: [], renders_order: ["x"] },
        { id: "4", title: "No render", tags: [], renders_order: [] },
      ] };
    });
    const assets = await collect(gpuopenMatlib());
    expect(assets.map((a) => a.key)).toEqual(["1", "2"]);
    expect(assets[0]).toEqual({ key: "1", title: "Oak", tags: ["Tag shared", "Tag wood"], type: 1,
      url: "https://matlib.gpuopen.com/main/materials/all?material=1", image: "https://image.matlib.gpuopen.com/render1.jpeg" });
    expect(requests.filter((r) => r === "/api/tags/shared")).toHaveLength(1);
    expect(requests.filter((r) => r.startsWith("/api/materials/"))).toHaveLength(2);
  });

  test("rejects malformed lists, tags, and untrusted pagination hosts", async () => {
    mockFetch(() => ({ results: {} }));
    await expect(collect(gpuopenMatlib())).rejects.toThrow("invalid material list");
    mockFetch((url) => url.pathname.startsWith("/api/tags/") ? {} : { results: [{ id: "1", title: "Oak", tags: [1], renders_order: [1] }], next: null });
    await expect(collect(gpuopenMatlib())).rejects.toThrow("invalid tag");
    mockFetch(() => ({ results: [{ id: "1", title: "TH: ignored" }], next: "https://evil.example/api/materials/" }));
    await expect(collect(gpuopenMatlib())).rejects.toThrow("unexpected pagination");
  });
});

describe("Textures.com", () => {
  test("uses the free filter, maps categories and skips explicitly unavailable assets", async () => {
    const pages: string[] = [];
    mockFetch((url) => {
      expect(url.searchParams.get("filter")).toBe("free");
      const page = url.searchParams.get("page")!;
      pages.push(page);
      const item = (id: number, category: number, free = true) => ({ filenameWithoutSet: `Texture${id}`, picture: `/image${id}.jpg`,
        defaultCategoryId: category, defaultPhotoSet: { id, titleThumbnail: `Title ${id}`, hasFreeSample: free } });
      return { success: true, data: page === "1" ? [item(1, 114548), item(2, 114552, false)]
        : page === "2" ? [item(3, 114553), item(4, 99999)] : [] };
    });
    const assets = await collect(texturesCom());
    expect(pages).toEqual(["1", "2", "3"]);
    expect(assets.map((a) => a.type)).toEqual([AssetType.PbrMaterial, AssetType.Model3d, AssetType.Other]);
    expect(assets[0]).toEqual({ key: "1", title: "Title 1", tags: ["Title", "1"], type: 1,
      url: "https://textures.com/download/Texture1/1", image: "https://textures.com/image1.jpg" });
  });

  test("rejects malformed data and terminates on repeated pages", async () => {
    mockFetch(() => ({ success: false, data: [] }));
    await expect(collect(texturesCom())).rejects.toThrow("invalid asset list");
    let count = 0;
    mockFetch(() => { count++; return { data: [{ filenameWithoutSet: "t", picture: "/a.jpg", defaultCategoryId: 23740,
      defaultPhotoSet: { id: 1, titleThumbnail: "Sky" } }] }; });
    expect((await collect(texturesCom())).map((a) => a.type)).toEqual([AssetType.Hdri]);
    expect(count).toBe(2);
  });
});

describe("Twinbru", () => {
  test("filters products, paginates and resolves the first available thumbnail scene", async () => {
    const scenes: string[] = [];
    const pages: string[] = [];
    const product = (itemId: string, extra = {}) => ({ itemId, designName: "Linen", collectionName: "Linen",
      main_colour_type_description: "Blue", has3dTexture: true, class: "100% Cotton", end_use: ["Drapery", "Cotton"], ...extra });
    mockFetch((url) => {
      if (url.pathname.endsWith("products")) {
        const page = url.searchParams.get("page")!;
        pages.push(page);
        expect(url.searchParams.get("prefilter")).toBe("status.eq.RN/bvs_special.ne.any(customer%20special,treatment%20special)/has3dTexture.eq.True");
        return { totalPageCount: 2, results: page === "1" ? [
          { item: product("1") }, { item: product("bad", { has3dTexture: false }) },
          { item: product("special", { bvs_special: "customer special" }) },
        ] : [{ item: product("2", { designName: "Weave", collectionName: "Home" }) }] };
      }
      const filter = url.searchParams.get("filter")!;
      scenes.push(filter);
      if (filter.includes("Swatch_ruler")) return { results: [] };
      return { results: [{ item: { assetId: filter.includes("stockId.eq.1") ? "pic1" : "pic2" } }] };
    });
    const assets = await collect(twinbru());
    expect(pages).toEqual(["1", "2"]);
    expect(scenes).toHaveLength(4);
    expect(assets.map((a) => a.title)).toEqual(["Linen / Blue", "Weave / Home / Blue"]);
    expect(assets[0]).toEqual({ key: "1", title: "Linen / Blue", url: "https://textures.twinbru.com/products/1",
      type: 1, image: "https://cdn.twinbru.com/ods/assets/pic1/Thumbnail.jpg", tags: ["100%", "Cotton", "Linen", "Blue", "Drapery"] });
  });

  test("skips products without any render and rejects malformed thumbnail payloads", async () => {
    const product = { itemId: "1", designName: "D", collectionName: "C", main_colour_type_description: "Blue" };
    let calls = 0;
    mockFetch((url) => url.pathname.endsWith("products") ? { results: [{ item: product }], totalPageCount: 1 }
      : (++calls, { results: [] }));
    expect(await collect(twinbru())).toEqual([]);
    expect(calls).toBe(7);
    mockFetch((url) => url.pathname.endsWith("products") ? { results: [{ item: product }] } : {});
    await expect(collect(twinbru())).rejects.toThrow("invalid thumbnail list");
  });

  test("falls back to the currently published USD swatch scene", async () => {
    const calls: string[] = [];
    mockFetch((url) => {
      if (url.pathname.endsWith("products")) return { totalPageCount: 1, results: [{ item: {
        itemId: "269281", designName: "Framework", collectionName: "Framework", main_colour_type_description: "Natural",
      } }] };
      const filter = url.searchParams.get("filter")!;
      calls.push(filter);
      return { results: filter.includes("Swatch_ruler_USD") ? [{ item: { assetId: "swatch" } }] : [] };
    });
    expect((await collect(twinbru()))[0]?.image).toBe("https://cdn.twinbru.com/ods/assets/swatch/Thumbnail.jpg");
    expect(calls).toHaveLength(6);
  });
});