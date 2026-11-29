import { Util } from "../util";

export const CreatorLicenseTypeValues = Util.literalUnion(["public-domain", "open", "any"]);
export type CreatorLicenseType = (typeof CreatorLicenseTypeValues.values)[number];

export namespace CreatorLicenseType {
  export const toId = new Map<CreatorLicenseType, number>([
    ["public-domain", 1],
    ["open", 2],
    ["any", 3]
  ]);

  export const fromId = Util.reverseMap(toId);
}
