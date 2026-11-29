import { creatorBySlug } from "../creator/creator.ts";
import { ambientCg } from "./ambientcg.ts";
import { polyHaven } from "./polyhaven.ts";
import { threeDTextures } from "./3d-textures.ts";
import { tex1Feed } from "./tex1.ts";
import { cgBookcase } from "./cgbookcase.ts";
import { pbrPx } from "./pbr-px.ts";
import { gpuopenMatlib } from "./gpuopen-matlib.ts";
import { noEmotionHdrs } from "./noemotionhdrs.ts";
import { rawCatalog } from "./rawcatalog.ts";
import { poliigon } from "./poliigon.ts";
import { texturesCom } from "./textures-com.ts";
import { cgMood } from "./cgmood.ts";
import { threeDScans } from "./three-d-scans.ts";
import { locationTextures } from "./location-textures.ts";
import { twinbru } from "./twinbru.ts";
import { lightbeans } from "./lightbeans.ts";
import type { Adapter } from "./shared.ts";

export const adapters: Record<string, Adapter> = {
  ambientcg: ambientCg, polyhaven: polyHaven, "3d-textures": threeDTextures,
  sharetextures: () => tex1Feed(creatorBySlug("sharetextures")!),
  texturecan: () => tex1Feed(creatorBySlug("texturecan")!),
  cgbookcase: cgBookcase, "pbr-px": pbrPx, "gpuopen-matlib": gpuopenMatlib,
  noemotionhdrs: noEmotionHdrs, rawcatalog: rawCatalog, poliigon,
  "textures-com": texturesCom, cgmood: cgMood, "three-d-scans": threeDScans,
  "location-textures": locationTextures, twinbru, lightbeans,
};