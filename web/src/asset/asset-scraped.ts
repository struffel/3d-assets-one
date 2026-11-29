import type { AssetType } from "./asset-type.ts";
import { Asset } from "./asset.ts";
import { Creator } from "../creator/creator.ts";

export class ScrapedAsset extends Asset {
  constructor(
    id: number,
    title: string,
    url: string,
    type: AssetType,
    creator: Creator,
    date: string,
    public thumbnailData: Blob
  ) {
    super(id, title, url, type, creator, date);
  }
}