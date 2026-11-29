import { AssetType } from "../asset/asset-type.ts";
import { json, type Candidate, type IsIndexed } from "./shared.ts";

const listUrl = "https://api.pbrpx.com/home/api_product/getPmsg?page_number=";
const detailUrl = "https://api.pbrpx.com/home/api_product/getasset";

export async function* pbrPx(isIndexed?: IsIndexed): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  for (let page = 1; page <= 2000; page++) {
    const data = await json(listUrl + page);
    if (!data || !Array.isArray(data.data?.data) || (data.errno != null && Number(data.errno) !== 0)) {
      throw new Error("PBRPX returned an invalid product list");
    }
    const products = data.data.data;
    if (!products.length) return;
    let newIds = 0;
    for (const product of products) {
      const id = typeof product?.id === "string" || typeof product?.id === "number" ? String(product.id).trim() : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      newIds++;
      const url = `https://library.pbrpx.com/#/asset?asset=${encodeURIComponent(id)}`;
      if (await isIndexed?.(id, url)) continue;
      const response = await json(detailUrl, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ asset: id }),
      });
      // The legacy validation endpoint regards a nonzero errno as an unavailable asset.
      if (response && response.errno != null && Number(response.errno) !== 0) continue;
      if (!response || !Array.isArray(response.data)) throw new Error("PBRPX returned invalid asset details");
      const asset = response.data[0];
      if (!asset) continue;
      if (asset.id != null && String(asset.id) !== id) throw new Error("PBRPX returned mismatched asset details");
      if (typeof asset.ename !== "string" || !asset.ename.trim() || typeof asset.zips !== "string" || typeof asset.img_url !== "string") {
        throw new Error("PBRPX returned malformed asset details");
      }
      const images = asset.img_url.split("+").filter((image: string) => image.trim());
      const imagePath = images.filter((image: string) => image.includes("preview_360_360")).at(-1) ?? images[0];
      if (!imagePath) continue;
      const image = new URL(imagePath, "https://asset.pbrpx.com/");
      if (image.protocol === "http:") image.protocol = "https:";
      if (image.protocol !== "https:") continue;
      const type = asset.zips.startsWith("HDRI") ? AssetType.Hdri
        : asset.zips.startsWith("Textures") ? AssetType.PbrMaterial
        : asset.zips.startsWith("3D_Model") ? AssetType.Model3d : AssetType.Other;
      yield { key: id, url,
        title: asset.ename, tags: asset.ename.split(/[^A-Za-z0-9]+/).filter(Boolean), type, image: image.href };
    }
    if (!newIds || (Number.isInteger(data.data.totalPages) && page >= data.data.totalPages)) return;
  }
}