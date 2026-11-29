import { load } from "cheerio";
import { AssetType } from "../asset/asset-type.ts";
import { fetchUrl, type Candidate } from "./shared.ts";

const base = "https://cgmood.com";

function httpsUrl(value: string, page: string): URL {
  if (!value.trim()) throw new Error("CGMood: missing URL");
  const url = new URL(value, page);
  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") throw new Error(`CGMood: invalid URL ${value}`);
  return url;
}

export async function* cgMood(): AsyncGenerator<Candidate> {
  const pages = new Set<string>();
  const seen = new Set<string>();
  // The legacy scraper persisted a cursor; this stateless adapter traverses the full list.
  for (let page = 1; page <= 1000; page++) {
    const pageUrl = `${base}/free?page=${page}`;
    const $ = load(await (await fetchUrl(pageUrl)).text());
    const images = $(".product img");
    if (!images.length) {
      if (!/no (?:assets|results|products|items)\b/i.test($("body").text()) && !(page > 1 && $('[class*="product-list"], [class*="products"]').length)) throw new Error("CGMood: unrecognised empty page");
      return;
    }
    const signature = images.toArray().map((image) => $(image).attr("data-product-url") ?? "").join("\n");
    if (pages.has(signature)) throw new Error(`CGMood: repeated product page ${page}`);
    pages.add(signature);
    for (const imageElement of images.toArray()) {
      const image = $(imageElement);
      const rawUrl = image.attr("data-product-url");
      if (!rawUrl) throw new Error(`CGMood: missing product URL at ${pageUrl}`);
      const url = httpsUrl(rawUrl, pageUrl);
      const type = /\/3d-model\//.test(url.pathname) ? AssetType.Model3d : /\/material\//.test(url.pathname) ? AssetType.PbrMaterial : undefined;
      if (type === undefined) continue;
      if (!/^(?:www\.)?cgmood\.com$/i.test(url.hostname)) throw new Error(`CGMood: invalid asset URL ${url.href}`);
      const title = image.attr("data-product-title")?.trim();
      if (!title) throw new Error(`CGMood: missing product title at ${pageUrl}`);
      const thumbnail = httpsUrl(image.attr("src") ?? "", pageUrl).href;
      url.hash = "";
      if (seen.has(url.href)) continue;
      seen.add(url.href);
      yield { key: url.href, url: url.href, title, tags: title.split(/[^A-Za-z0-9]+/).filter(Boolean), type, image: thumbnail };
    }
  }
  throw new Error("CGMood: reached pagination safety limit");
}