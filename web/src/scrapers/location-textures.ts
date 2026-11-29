import { load } from "cheerio";
import { AssetType } from "../asset/asset-type.ts";
import { fetchUrl, type Candidate, type IsIndexed } from "./shared.ts";

const base = "https://locationtextures.com/panoramas/free-panoramas/";

export async function* locationTextures(isIndexed?: IsIndexed): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  for (let page = 1; ; page++) {
    const indexUrl = `${base}?page=${page}`;
    const $ = load(await (await fetchUrl(indexUrl, { redirect: "error" })).text());
    if (!$("#product-category").length) throw new Error("Location Textures returned an unrecognized index page");
    const links = $("#product-category a.pack-link").toArray();
    if (!links.length) return;
    let newLinks = 0;
    for (const element of links) {
      const link = $(element);
      const img = link.find("img.pack-link-img").first();
      const rawUrl = link.attr("href"), title = img.attr("title")?.trim(), rawImage = img.attr("data-src");
      if (!rawUrl || !title || !rawImage) continue;
      let url: URL, image: URL;
      try { url = new URL(rawUrl, indexUrl); image = new URL(rawImage, indexUrl); } catch { continue; }
      if (url.protocol !== "https:" || image.protocol !== "https:" || seen.has(url.href)) continue;
      seen.add(url.href);
      newLinks++;
      if (await isIndexed?.(url.href, url.href)) continue;
      const detail = load(await (await fetchUrl(url.href, { redirect: "error" })).text());
      const detailTags = detail("section a[href*='?tag']").toArray().map((tag) => detail(tag).text());
      yield { key: url.href, url: url.href, title, tags: [...title.split(/[^A-Za-z0-9]+/).filter(Boolean), ...detailTags],
        type: AssetType.Hdri, image: image.href };
    }
    // Prevent an endless crawl if the server repeats the last page.
    if (!newLinks) return;
  }
}