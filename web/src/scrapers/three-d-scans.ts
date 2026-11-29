import { load } from "cheerio";
import { AssetType } from "../asset/asset-type.ts";
import { fetchUrl, type Candidate } from "./shared.ts";

const base = "https://threedscans.com";

function httpsUrl(value: string, page: string): URL {
  if (!value.trim()) throw new Error("Three D Scans: missing URL");
  const url = new URL(value, page);
  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") throw new Error(`Three D Scans: invalid URL ${value}`);
  return url;
}

export async function* threeDScans(): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  for (let page = 1; page <= 1000; page++) {
    const pageUrl = `${base}/page/${page}`;
    let response: Response;
    try { response = await fetchUrl(pageUrl); }
    catch (error) {
      // WordPress returns 404 for page numbers beyond the final page.
      if (page > 1 && error instanceof Error && error.message === `${pageUrl}: HTTP 404`) return;
      throw error;
    }
    const $ = load(await response.text());
    const links = $("article a").filter((_i, element) => $(element).find("img.frontPageImg").length > 0);
    if (!links.length) {
      if (page > 1 && /no (?:assets|results|posts|items)\b/i.test($("body").text())) return;
      throw new Error("Three D Scans: unrecognised index page");
    }
    let fresh = 0;
    for (const link of links.toArray()) {
      const element = $(link);
      const url = httpsUrl(element.attr("href") ?? "", pageUrl);
      if (!/^(?:www\.)?threedscans\.com$/i.test(url.hostname)) throw new Error(`Three D Scans: invalid asset URL ${url.href}`);
      url.hash = "";
      const title = element.attr("title")?.trim();
      const image = httpsUrl(element.find("img.frontPageImg").first().attr("src") ?? "", pageUrl).href;
      if (!title) throw new Error(`Three D Scans: missing asset title at ${pageUrl}`);
      if (seen.has(url.href)) continue;
      seen.add(url.href);
      fresh++;
      yield { key: url.href, url: url.href, title, tags: [...title.split(/[^A-Za-z0-9]+/).filter(Boolean), "statue", "sculpture"], type: AssetType.Model3d, image };
    }
    if (!fresh) throw new Error(`Three D Scans: repeated asset page ${page}`);
  }
  throw new Error("Three D Scans: reached pagination safety limit");
}