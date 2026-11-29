import { AssetType } from "../asset/asset-type.ts";
import { json, type Candidate, type IsIndexed } from "./shared.ts";

const api = "https://api.matlib.gpuopen.com";

export async function* gpuopenMatlib(isIndexed?: IsIndexed): AsyncGenerator<Candidate> {
  let url = `${api}/api/materials/?limit=50&ordering=-published_date&status=Published&updateKey=1&offset=0`;
  const visited = new Set<string>();
  const seen = new Set<string>();
  const tags = new Map<string, string>();
  while (url && !visited.has(url) && visited.size < 2000) {
    visited.add(url);
    const data = await json(url);
    if (!data || !Array.isArray(data.results) || (data.next != null && typeof data.next !== "string")) {
      throw new Error("GPUOpen returned an invalid material list");
    }
    if (!data.results.length) return;
    for (const material of data.results) {
      const id = typeof material?.id === "string" || typeof material?.id === "number" ? String(material.id).trim() : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      if (typeof material.title !== "string" || !material.title.trim()) throw new Error("GPUOpen returned a malformed material");
      if (material.title.startsWith("TH: ") || (material.status != null && material.status !== "Published")) continue;
      const assetUrl = `https://matlib.gpuopen.com/main/materials/all?material=${encodeURIComponent(id)}`;
      if (await isIndexed?.(id, assetUrl)) continue;
      if (!Array.isArray(material.tags) || !Array.isArray(material.renders_order)) throw new Error("GPUOpen returned a malformed material");
      const render = material.renders_order[0];
      if ((typeof render !== "string" && typeof render !== "number") || !String(render).trim()) continue;
      const resolved: string[] = [];
      for (const tag of material.tags) {
        if ((typeof tag !== "string" && typeof tag !== "number") || !String(tag).trim()) throw new Error("GPUOpen returned an invalid tag ID");
        const key = String(tag);
        if (!tags.has(key)) {
          const value = await json(`${api}/api/tags/${encodeURIComponent(key)}`);
          if (!value || typeof value.title !== "string") throw new Error("GPUOpen returned an invalid tag");
          tags.set(key, value.title);
        }
        const value = tags.get(key)!;
        if (value) resolved.push(value);
      }
      yield { key: id, url: assetUrl,
        title: material.title, tags: resolved, type: AssetType.PbrMaterial,
        image: `https://image.matlib.gpuopen.com/${encodeURIComponent(String(render))}.jpeg` };
    }
    if (!data.next) return;
    const next = new URL(data.next, api);
    if (next.protocol === "http:") next.protocol = "https:";
    if (next.protocol !== "https:" || next.host !== "api.matlib.gpuopen.com" || next.pathname !== "/api/materials/") {
      throw new Error("GPUOpen returned an unexpected pagination URL");
    }
    url = next.href;
  }
}