export const ASSET_SORTINGS = ["latest", "popular", "oldest", "random"] as const;
export type AssetSorting = typeof ASSET_SORTINGS[number];

export function isAssetSorting(value: string | undefined): value is AssetSorting {
  return (ASSET_SORTINGS as readonly string[]).includes(value ?? "");
}