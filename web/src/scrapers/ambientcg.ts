import { AssetType, type AssetType as AssetTypeValue } from "../asset/asset-type.ts";
import { json, type Candidate } from "./shared.ts";

const ambientTypes: Record<string, AssetTypeValue> = {
  Material: 1, Decal: 1, Atlas: 1, PlainTexture: 1, HDRI: 4, HDRIElement: 4,
  "3DModel": 2, SBSAR: 3, Substance: 3, SculptingBrush: 0, Terrain: 0, Brush: 0,
};
export async function* ambientCg(): AsyncGenerator<Candidate> {
  let url = "https://ambientcg.com/api/v2/full_json?limit=100&offset=0&include=displayData,tagData,imageData";
  const visited = new Set<string>();
  while (url && !visited.has(url) && visited.size < 200) {
    visited.add(url);
    const data = await json(url);
    if (!Array.isArray(data.foundAssets)) throw new Error("ambientCG returned an invalid asset list");
    for (const a of data.foundAssets) yield {
      key: String(a.assetId ?? ""), url: a.shortLink, title: a.displayName,
      tags: Array.isArray(a.tags) ? a.tags : [], type: ambientTypes[a.dataType] ?? AssetType.Other,
      image: a.previewImage?.["512-PNG"],
    };
    url = data.nextPageHttp ? String(data.nextPageHttp).replace(/^http:/, "https:") : "";
    if (url && new URL(url).hostname !== "ambientcg.com") throw new Error("Unexpected ambientCG pagination host");
  }
}