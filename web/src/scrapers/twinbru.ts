import { AssetType } from "../asset/asset-type.ts";
import { json, type Candidate, type IsIndexed } from "./shared.ts";

const base = "https://textures.twinbru.com";
const scenes = ["Swatch_ruler", "BL_20_CU", "BL_65_CU", "BL_20", "BL_65", "Swatch_ruler_USD", "Ball_20_USD"];
const tagFields = ["class", "use", "finish", "quality", "characteristics", "brand", "company", "designName",
  "collectionName", "colouring", "main_colour_type_description", "cat_woven", "end_use", "colour_type_description"];

export async function* twinbru(isIndexed?: IsIndexed): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  for (let page = 1; page <= 2000; page++) {
    const query = new URLSearchParams({ pageSize: "50", sortAttribute: "launch", sortDirection: "DSC",
      prefilter: "status.eq.RN/bvs_special.ne.any(customer%20special,treatment%20special)/has3dTexture.eq.True", page: String(page) });
    const data = await json(`${base}/api/ods/products?${query}`);
    if (!data || !Array.isArray(data.results)) throw new Error("Twinbru returned an invalid product list");
    if (!data.results.length) return;
    let newIds = 0;
    for (const result of data.results) {
      const product = result?.item;
      if (!product || typeof product !== "object") continue;
      const id = typeof product.itemId === "string" || typeof product.itemId === "number" ? String(product.itemId).trim() : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      newIds++;
      if (product.has3dTexture === false || product.status != null && product.status !== "RN") continue;
      const special = Array.isArray(product.bvs_special) ? product.bvs_special : [product.bvs_special];
      if (special.some((value: unknown) => typeof value === "string" && /^(customer|treatment) special$/i.test(value))) continue;
      const url = `${base}/products/${encodeURIComponent(id)}`;
      if (await isIndexed?.(id, url)) continue;
      if (typeof product.designName !== "string" || typeof product.collectionName !== "string" || typeof product.main_colour_type_description !== "string") {
        throw new Error("Twinbru returned a malformed product");
      }
      const title = product.designName === product.collectionName
        ? `${product.collectionName} / ${product.main_colour_type_description}`
        : `${product.designName} / ${product.collectionName} / ${product.main_colour_type_description}`;
      let image = "";
      for (const scene of scenes) {
        const params = new URLSearchParams({ pageSize: "200", filter: `renderScene.eq.${scene}/stockId.eq.${id}` });
        const assets = await json(`${base}/api/ods/assets?${params}`);
        if (!assets || !Array.isArray(assets.results)) throw new Error("Twinbru returned an invalid thumbnail list");
        if (!assets.results.length) continue;
        const assetId = assets.results[0]?.item?.assetId;
        if ((typeof assetId !== "string" && typeof assetId !== "number") || !String(assetId).trim()) throw new Error("Twinbru returned a malformed thumbnail");
        image = `https://cdn.twinbru.com/ods/assets/${encodeURIComponent(String(assetId))}/Thumbnail.jpg`;
        break;
      }
      if (!image) continue;
      const tags = [...new Set(tagFields.flatMap((field) => {
        const value = product[field];
        return (Array.isArray(value) ? value : [value]).flatMap((part: unknown) =>
          typeof part === "string" ? part.split(/[^A-Za-z0-9%]+/).filter(Boolean) : []);
      }))] as string[];
      yield { key: id, url, title, tags, type: AssetType.PbrMaterial, image };
    }
    if (!newIds || (Number.isInteger(data.totalPageCount) && page >= data.totalPageCount)) return;
  }
}