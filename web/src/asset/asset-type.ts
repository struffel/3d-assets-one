
import { Util } from "../util";
import { AssetSorting } from "./asset-sorting";

export const AssetTypeValues = Util.literalUnion(["other", "pbr-material", "3d-model", "sbsar", "hdri"]);
export type AssetType = (typeof AssetTypeValues.values)[number];

export namespace AssetType {

  export const toId: Map<AssetType, number>
    = new Map([
      ["other", 0],
      ["pbr-material", 1],
      ["3d-model", 2],
      ["sbsar", 3],
      ["hdri", 4]
    ]);

  export const fromId: Map<number, AssetType> = Util.reverseMap(toId);

  export const toTitle: Map<AssetType, string>
    = new Map([
      ["other", "Other"],
      ["pbr-material", "PBR material"],
      ["3d-model", "3D model"],
      ["sbsar", "Substance material"],
      ["hdri", "HDRI"]
    ]);
}
