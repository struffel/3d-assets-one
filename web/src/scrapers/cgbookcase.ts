import { load } from "cheerio";
import { AssetType } from "../asset/asset-type.ts";
import { fetchUrl, type Candidate, type IsIndexed } from "./shared.ts";

const indexUrl = "https://www.cgbookcase.com/textures/";

function httpsUrl(value: string, base: string): URL {
  if (!value.trim()) throw new Error("CG Bookcase: missing URL");
  const url = new URL(value, base);
  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") throw new Error(`CG Bookcase: invalid URL ${value}`);
  return url;
}

function tex1Type(value: string): AssetType {
  switch (value) {
    case "pbr-scanned": case "pbr-procedural": case "pbr-approximated": case "pbr-multiangle": case "pbr-stereo": return AssetType.PbrMaterial;
    case "sbsar-procedural": return AssetType.SubstanceMaterial;
    case "hdri-real": return AssetType.Hdri;
    case "3d-modeled": case "3d-scanned": case "3d-models": return AssetType.Model3d;
    default: return AssetType.Other;
  }
}

export async function* cgBookcase(isIndexed?: IsIndexed): AsyncGenerator<Candidate> {
  const $ = load(await (await fetchUrl(indexUrl)).text());
  const links = new Set<string>();
  $('a[href*="/textures/"]').each((_i, element) => {
    const url = httpsUrl($(element).attr("href") ?? "", indexUrl);
    if (!/^(?:www\.)?cgbookcase\.com$/i.test(url.hostname) || !/^\/textures\/[^/]+\/?$/.test(url.pathname)) return;
    url.hash = "";
    url.searchParams.set("source", "3dassets.one");
    links.add(url.href);
  });
  if (!links.size) throw new Error("CG Bookcase: no texture links found in index");

  for (const url of links) {
    if (await isIndexed?.(url, url)) continue;
    const page = load(await (await fetchUrl(url)).text());
    const meta = new Map<string, string>();
    page("meta").each((_i, element) => {
      const name = page(element).attr("name") ?? page(element).attr("property");
      const content = page(element).attr("content");
      if (name && content !== undefined) meta.set(name.toLowerCase(), content);
    });
    const title = meta.get("tex1:name")?.trim();
    const type = meta.get("tex1:type")?.trim();
    const image = meta.get("tex1:preview-image");
    const tags = meta.get("tex1:tags");
    if (!title || !type || !image || tags === undefined || !meta.get("tex1:release-date")) {
      throw new Error(`CG Bookcase: missing TEX1 metadata at ${url}`);
    }
    yield { key: url, url, title, tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean), type: tex1Type(type), image: httpsUrl(image, url).href };
  }
}