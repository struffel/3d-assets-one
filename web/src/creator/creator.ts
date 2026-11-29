import type { CreatorLicenseType } from "./creator-license-type";
import { Util } from "../util";

export const CreatorValues = Util.literalUnion(["ambientcg", "polyhaven", "sharetextures", "3d-textures", "cgbookcase", "texturecan", "pbr-px", "gpuopen-matlib", "noemotionhdrs", "rawcatalog", "poliigon", "textures-com", "cgmood"]);
export type Creator = (typeof CreatorValues.values)[number];

export namespace Creator {

  export const toId = new Map<Creator, number>([
    ["ambientcg", 1],
    ["polyhaven", 2],
    ["sharetextures", 3],
    ["3d-textures", 4],
    ["cgbookcase", 5],
    ["texturecan", 6],
    ["pbr-px", 20],
    ["gpuopen-matlib", 10],
    ["noemotionhdrs", 7],
    ["rawcatalog", 11],
    ["poliigon", 14],
    ["textures-com", 15],
    ["cgmood", 16]
  ]);

  export const fromId = Util.reverseMap(toId);

  export const licenseType = new Map<Creator, CreatorLicenseType>([
    ["ambientcg", "public-domain"],
    ["polyhaven", "public-domain"],
    ["sharetextures", "public-domain"],
    ["3d-textures", "public-domain"],
    ["cgbookcase", "public-domain"],
    ["texturecan", "public-domain"],
    ["pbr-px", "public-domain"],
    ["gpuopen-matlib", "public-domain"],
    ["noemotionhdrs", "open"],
    ["rawcatalog", "other"],
    ["poliigon", "any"],
    ["textures-com", "any"],
    ["cgmood", "any"]
  ]);

  export const licenseUrl = new Map<Creator, string>([
    ["ambientcg", "https://docs.ambientcg.com/license/"],
    ["polyhaven", "https://polyhaven.com/license"],
    ["sharetextures", "https://www.sharetextures.com/p/license"],
    ["3d-textures", "https://3dtextures.me/about/"],
    ["cgbookcase", "https://www.cgbookcase.com/textures"],
    ["texturecan", "https://www.texturecan.com/terms/"],
    ["pbr-px", "https://pbrpx.com/privacy-policy/"],
    ["gpuopen-matlib", ""],
    ["noemotionhdrs", ""],
    ["rawcatalog", ""],
    ["poliigon", ""],
    ["textures-com", ""],
    ["cgmood", ""]
  ]);

  export const title = new Map<Creator, string>([
    ["ambientcg", "ambientCG"],
    ["polyhaven", "Poly Haven"],
    ["sharetextures", "Share Textures"],
    ["3d-textures", "3D Textures"],
    ["cgbookcase", "CG Bookcase"],
    ["texturecan", "Texture Can"],
    ["pbr-px", "PBRPX"],
    ["gpuopen-matlib", "GPUOpen Matlib"],
    ["noemotionhdrs", "No Emotion HDRs"],
    ["rawcatalog", "Raw Catalog"],
    ["poliigon", "Poliigon"],
    ["textures-com", "Textures.com"],
    ["cgmood", "CG Mood"]
  ]);

  export const url = new Map<Creator, string>([
    ["ambientcg", "https://ambientcg.com"],
    ["polyhaven", "https://polyhaven.com"],
    ["sharetextures", "https://www.sharetextures.com"],
    ["3d-textures", "https://3dtextures.me"],
    ["cgbookcase", "https://cgbookcase.com"],
    ["texturecan", "https://www.texturecan.com"],
    ["pbr-px", "https://pbrpx.com"],
    ["gpuopen-matlib", ""],
    ["noemotionhdrs", ""],
    ["rawcatalog", ""],
    ["poliigon", ""],
    ["textures-com", ""],
    ["cgmood", ""]
  ]);

  export const description = new Map<Creator, string>([
    ["ambientcg", "2000+ Public Domain materials, HDRIs and models for Physically Based Rendering."],
    ["polyhaven", 'The Public 3D Asset Library - A combination of the websites "HDRI Haven", "Texture Haven" and "3D Model Haven."'],
    ["sharetextures", "ShareTextures.com is creating and sharing PBR textures since 2018."],
    ["3d-textures", "Free seamless PBR textures and unique creations in Substance Designer."],
    ["cgbookcase", "Free PBR textures that come with all the map types needed to create photorealistic materials."],
    ["texturecan", "Free PBR textures for your projects."],
    ["pbr-px", "Public domain PBR textures."],
    ["gpuopen-matlib", ""],
    ["noemotionhdrs", ""],
    ["rawcatalog", ""],
    ["poliigon", ""],
    ["textures-com", ""],
    ["cgmood", ""]
  ]);

  export const scraper = new Map<Creator, Scraper>([
  ]);
}