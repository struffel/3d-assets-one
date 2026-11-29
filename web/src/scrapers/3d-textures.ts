import { AssetType } from "../asset/asset-type.ts";
import type { Candidate, JsonObject } from "./shared.ts";

export async function* threeDTextures(): AsyncGenerator<Candidate> {
  for (let page = 1; page <= 200; page++) {
    const response = await fetch(`https://3dtextures.me/wp-json/wp/v2/posts?_embed&per_page=100&page=${page}&orderby=date`, { signal: AbortSignal.timeout(30000) });
    if (response.status === 400 && page > 1) return;
    if (!response.ok) throw new Error(`3D Textures: HTTP ${response.status}`);
    const posts = await response.json() as JsonObject[];
    if (!Array.isArray(posts)) throw new Error("3D Textures returned an invalid asset list");
    if (!posts.length) return;
    for (const p of posts) {
      const media = p._embedded?.["wp:featuredmedia"]?.[0];
      yield { key: String(p.id), url: p.link, title: String(p.title?.rendered ?? "").replace(/<[^>]*>/g, ""),
        tags: (p._embedded?.["wp:term"] ?? []).flat().map((t: JsonObject) => t.name).filter((t: unknown) => typeof t === "string"),
        type: AssetType.PbrMaterial, image: media?.media_details?.sizes?.square?.source_url ?? media?.source_url ?? p.jetpack_featured_media_url };
    }
  }
}