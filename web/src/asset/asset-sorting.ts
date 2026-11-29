import { AssetType } from "./asset-type";
import { Util } from "../util";   

export const AssetSortingValues = Util.literalUnion(["latest", "popular", "oldest", "random"]);
export type AssetSorting = (typeof AssetSortingValues.values)[number];


export namespace AssetSorting {
  export const toTitle: Map<AssetSorting, string>
    = new Map([
      ["latest", "Latest"],
      ["popular", "Popular"],
      ["oldest", "Oldest"],
      ["random", "Random"]
    ]);
}