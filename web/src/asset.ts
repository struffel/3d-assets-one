import type { AssetType } from "./asset-types.ts";
export type StoredAsset = {
  id: number; title: string; url: string; typeId: AssetType;
  creatorId: number; thumbnail: string; date: string; clicks: number;
};
export function getThumbnailUrl(asset: StoredAsset): string {
  return `${(process.env.CDN_URL ?? "http://localhost:7001").replace(/\/$/, "")}/${asset.thumbnail}`;
}