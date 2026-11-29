export const AssetType = {
  Other: 0,
  PbrMaterial: 1,
  Model3d: 2,
  SubstanceMaterial: 3,
  Hdri: 4,
} as const;

// A type and a value may share a name, because they live in separate namespaces.
export type AssetType = (typeof AssetType)[keyof typeof AssetType]; // 0 | 1 | 2 | 3 | 4

// Record<AssetType, ...> makes the compiler reject a missing case, like PHP's exhaustive match().
const ASSET_TYPE_INFO: Record<AssetType, { slug: string; title: string }> = {
  [AssetType.Other]: { slug: "other", title: "Other" },
  [AssetType.PbrMaterial]: { slug: "pbr-material", title: "PBR material" },
  [AssetType.Model3d]: { slug: "3d-model", title: "3D model" },
  [AssetType.SubstanceMaterial]: { slug: "sbsar", title: "Substance material" },
  [AssetType.Hdri]: { slug: "hdri", title: "HDRI" },
};

const SLUG_TO_TYPE = new Map<string, AssetType>(
  Object.entries(ASSET_TYPE_INFO).map(([id, info]) => [info.slug, Number(id) as AssetType] as const),
);

export function assetTypeSlug(type: AssetType): string {
  return ASSET_TYPE_INFO[type].slug;
}

export function assetTypeTitle(type: AssetType): string {
  return ASSET_TYPE_INFO[type].title;
}

export function assetTypeFromSlug(slug: string): AssetType | undefined {
  return SLUG_TO_TYPE.get(slug);
}

// For untrusted numbers, such as DB values.
export function isAssetType(value: number): value is AssetType {
  return value in ASSET_TYPE_INFO;
}