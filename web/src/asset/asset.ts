import type { Creator } from "../creator/creator.ts";
import type { AssetType } from "./asset-type.ts";

export abstract class Asset {

  constructor(
    public id: number,
    public title: string,
    public url: string,
    public type: AssetType,
    public creator: Creator,
    public date: string,
  ) { }
}
