import { load } from "cheerio";
import { AssetType } from "../asset/asset-type.ts";
import { fetchUrl, type Candidate, type IsIndexed } from "./shared.ts";

const sitemap = "https://lightbeans.com/sitemap.xml";
const bannedTags = new Set(["Lightbeans", "|", "-", "from"]);

export async function* lightbeans(isIndexed?: IsIndexed): AsyncGenerator<Candidate> {
  const xml = load(await (await fetchUrl(sitemap, { redirect: "error" })).text(), { xmlMode: true });
  if (!xml("urlset").length) throw new Error("Lightbeans returned an invalid sitemap");
  const seen = new Set<string>();
  for (const element of xml("urlset > url > loc").toArray()) {
    const rawUrl = xml(element).text().trim();
    let url: URL;
    try { url = new URL(rawUrl); } catch { continue; }
    if (url.protocol !== "https:" || url.hostname !== "lightbeans.com" || !url.pathname.startsWith("/en/texture/") || seen.has(url.href)) continue;
    seen.add(url.href);
    if (await isIndexed?.(url.href, url.href)) continue;
    const $ = load(await (await fetchUrl(url.href, { redirect: "error" })).text());
    const title = ($('meta[property="og:title"], meta[name="og:title"]').first().attr("content") ?? "").replaceAll("| Lightbeans", "").trim();
    const rawImage = ($('meta[property="og:image"], meta[name="og:image"]').first().attr("content") ?? "").replaceAll("dynamic-rectangle-image", "dynamic-square-image");
    if (!title || !rawImage) continue;
    let image: URL;
    try { image = new URL(rawImage, url); } catch { continue; }
    if (image.protocol !== "https:") continue;
    const tags = title.split(" ").filter((tag) => tag && !bannedTags.has(tag));
    // The legacy scraper cropped this image; the shared pipeline accepts URLs only.
    yield { key: url.href, url: url.href, title, tags, type: AssetType.PbrMaterial, image: image.href };
  }
}