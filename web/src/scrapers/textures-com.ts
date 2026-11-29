import { AssetType, type AssetType as AssetTypeValue } from "../asset/asset-type.ts";
import { json, type Candidate } from "./shared.ts";

const categories: Record<number, AssetTypeValue> = {
  114553: 2, 114561: 0, 114548: 1, 114563: 1, 114570: 2, 114558: 1, 114557: 0,
  114552: 4, 23740: 4, 114568: 0, 114571: 0, 114579: 2, 114590: 2, 114576: 2,
};

export async function* texturesCom(): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  // The legacy scraper stops before page 20 as a safety limit.
  for (let page = 1; page < 20; page++) {
    const data = await json(`https://www.textures.com/api/v1/texture/search?filter=free&page=${page}`);
    if (!data || !Array.isArray(data.data) || data.success === false) throw new Error("Textures.com returned an invalid asset list");
    if (!data.data.length) return;
    let newIds = 0;
    for (const asset of data.data) {
      const set = asset?.defaultPhotoSet;
      const id = typeof set?.id === "string" || typeof set?.id === "number" ? String(set.id).trim() : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      newIds++;
      if (asset.enabled === 0 || asset.enabled === false || set.hasFreeSample === false) continue;
      if (typeof asset.filenameWithoutSet !== "string" || !asset.filenameWithoutSet.trim() ||
          typeof set.titleThumbnail !== "string" || !set.titleThumbnail.trim() || typeof asset.picture !== "string" || !asset.picture.trim()) {
        throw new Error("Textures.com returned a malformed asset");
      }
      const image = new URL(asset.picture, "https://textures.com/");
      if (image.protocol === "http:") image.protocol = "https:";
      if (image.protocol !== "https:") continue;
      yield { key: id, url: `https://textures.com/download/${encodeURIComponent(asset.filenameWithoutSet)}/${encodeURIComponent(id)}`,
        title: set.titleThumbnail, tags: set.titleThumbnail.split(/[^A-Za-z0-9]+/).filter(Boolean),
        type: categories[Number(asset.defaultCategoryId)] ?? AssetType.Other, image: image.href };
    }
    if (!newIds) return;
  }
}