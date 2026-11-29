import type { AssetType } from "../asset/asset-type.ts";
import { json, type Candidate, type JsonObject } from "./shared.ts";

export async function* polyHaven(): AsyncGenerator<Candidate> {
  const data = await json("https://api.polyhaven.com/assets");
  if (!data || Array.isArray(data) || typeof data !== "object") throw new Error("Poly Haven returned an invalid asset list");
  for (const [key, a] of Object.entries(data) as [string, JsonObject][]) yield {
    key, url: `https://polyhaven.com/a/${encodeURIComponent(key)}`, title: a.name,
    tags: Array.isArray(a.tags) ? a.tags : [], type: ({ 0: 4, 1: 1, 2: 2 } as Record<number, AssetType>)[a.type] ?? 0,
    image: `https://cdn.polyhaven.com/asset_img/thumbs/${encodeURIComponent(key)}.png?height=512`,
  };
}