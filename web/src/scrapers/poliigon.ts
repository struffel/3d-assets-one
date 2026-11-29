import { load } from "cheerio";
import { AssetType } from "../asset/asset-type.ts";
import { fetchUrl, type Candidate } from "./shared.ts";

const base = "https://www.poliigon.com";

function httpsUrl(value: string, page: string): URL {
  if (!value.trim()) throw new Error("Poliigon: missing URL");
  const url = new URL(value, page);
  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") throw new Error(`Poliigon: invalid URL ${value}`);
  return url;
}

export async function* poliigon(): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  for (let page = 1; page < 20; page++) {
    const pageUrl = `${base}/free?sort=newest&page=${page}`;
    const $ = load(await (await fetchUrl(pageUrl)).text());
    const boxes = $("div.asset-box__item-inner");
    if (!boxes.length) {
      if (page === 1 && !/no (?:assets|results|products|items)\b/i.test($("body").text())) throw new Error("Poliigon: unrecognised index page");
      if (page > 1 && !/no (?:assets|results|products|items)\b/i.test($("body").text()) && !$('[class*="asset-box"], [class*="search-results"]').length) throw new Error("Poliigon: unrecognised empty page");
      return;
    }
    let fresh = 0;
    for (const box of boxes.toArray()) {
      const element = $(box);
      const url = httpsUrl(element.find("a.asset-box__item-link").first().attr("href") ?? "", pageUrl);
      if (!/^(?:www\.)?poliigon\.com$/i.test(url.hostname)) throw new Error(`Poliigon: invalid asset URL ${url.href}`);
      const type = /\/texture\//i.test(url.pathname) ? AssetType.PbrMaterial : /\/model\//i.test(url.pathname) ? AssetType.Model3d : /\/hdri\//i.test(url.pathname) ? AssetType.Hdri : undefined;
      if (type === undefined) throw new Error(`Poliigon: unknown asset type in ${url.href}`);
      const key = url.pathname.replace(/\/+$/, "").split("/").pop() ?? "";
      const title = element.find(".asset-box__item-title-name").first().text().trim();
      const image = httpsUrl(element.find("img").first().attr("src") ?? "", pageUrl).href;
      if (!key || !title) throw new Error(`Poliigon: missing asset metadata at ${pageUrl}`);
      if (seen.has(key)) continue;
      seen.add(key);
      fresh++;
      yield { key, url: url.href, title, tags: title.split(/[\s,]+/).filter(Boolean), type, image };
    }
    if (!fresh) throw new Error(`Poliigon: repeated asset page ${page}`);
  }
  throw new Error("Poliigon: reached pagination safety limit");
}