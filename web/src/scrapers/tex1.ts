import { load } from "cheerio";
import { runQuery } from "../db.ts";
import { AssetType } from "../asset/asset-type.ts";
import type { Creator } from "../creator/creator.ts";
import { fetchUrl, type Candidate } from "./shared.ts";

export async function* tex1Feed(creator: Creator): AsyncGenerator<Candidate> {
  const base = new URL(creator.url);
  const list = await (await fetchUrl(new URL("/tex1-list.php", base).href)).text();
  const urls = [...new Set(list.split(",").map((url) => url.trim()).filter(Boolean))];
  if (!urls.length) throw new Error(`${creator.name} returned an empty asset list`);
  for (const rawUrl of urls) {
    const url = new URL(rawUrl, base);
    if (url.protocol !== "https:" || (url.hostname !== base.hostname && url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, ""))) continue;
    if ((await runQuery("SELECT id FROM Asset WHERE url = ?", [url.href])).length) continue;
    const $ = load(await (await fetchUrl(url.href)).text());
    const metadata = new Map<string, string>();
    $("meta").each((_index, element) => {
      const name = $(element).attr("property") ?? $(element).attr("name");
      const content = $(element).attr("content");
      if (name && content) metadata.set(name.toLowerCase(), content);
    });
    const type = metadata.get("tex1:type") ?? "";
    const mappedType = type.startsWith("pbr-") ? AssetType.PbrMaterial : type.startsWith("sbsar-") ? AssetType.SubstanceMaterial : type.startsWith("hdri-") ? AssetType.Hdri : type.startsWith("3d-") ? AssetType.Model3d : AssetType.Other;
    const image = metadata.get("tex1:preview-image");
    yield { key: url.href, url: url.href, title: metadata.get("tex1:name") ?? metadata.get("og:title") ?? "",
      tags: (metadata.get("tex1:tags") ?? "").split(","), type: mappedType, image: image ? new URL(image, url).href : "" };
  }
}