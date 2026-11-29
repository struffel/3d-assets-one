import { load } from "cheerio";
import { AssetType } from "../asset/asset-type.ts";
import { fetchUrl, type Candidate } from "./shared.ts";

const feed = "https://rawcatalog.com/freeset.xml";

export async function* rawCatalog(): AsyncGenerator<Candidate> {
  const $ = load(await (await fetchUrl(feed, { redirect: "error" })).text(), { xmlMode: true });
  if (!$('freeset').length) throw new Error("Raw Catalog returned an invalid feed");
  const categories = [
    ["blueprints", AssetType.Other], ["materials", AssetType.PbrMaterial],
    ["atlases", AssetType.PbrMaterial], ["models", AssetType.Model3d],
  ] as const;
  const seen = new Set<string>();
  for (const [category, type] of categories) {
    for (const element of $(`freeset > ${category} file`).toArray()) {
      const item = $(element);
      const title = item.children("name").text().trim();
      const rawUrl = item.children("url").text().trim();
      const rawImage = item.children("cover").text().trim();
      if (!title || !rawUrl || !rawImage) continue;
      let url: URL, image: URL;
      try { url = new URL(rawUrl, feed); image = new URL(rawImage, feed); } catch { continue; }
      if (url.protocol !== "https:" || image.protocol !== "https:" || seen.has(url.href)) continue;
      seen.add(url.href);
      const tags = item.children("tags").children("tag").toArray().map((tag) => $(tag).text());
      yield { key: url.href, url: url.href, title, tags, type, image: image.href };
    }
  }
}