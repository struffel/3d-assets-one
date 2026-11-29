import type { Creator } from "../creator/creator.ts";
import type { AssetType } from "./asset-type.ts";
import { Asset } from "./asset.ts";

export class StoredAsset extends Asset {
  constructor(
    id: number,
    title: string,
    url: string,
    type: AssetType,
    creator: Creator,
    date: string,
    public clicks: number
  ) {
    super(id, title, url, type, creator, date);
  }

  getThumbnailUrl(): string {
    return `${(process.env.CDN_URL ?? "http://localhost:7001").replace(/\/$/, "")}/${this.id}.jpg`;
  }
}