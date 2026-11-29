import type { Context } from "hono";
import type { InValue } from "@libsql/client";
import { Creator, CreatorValues } from "../creator/creator.ts";
import type { CreatorLicenseType } from "../creator/creator-license-type";
import { CreatorLicenseTypeValues } from "../creator/creator-license-type";
import { AssetSortingValues, isAssetSorting, type AssetSorting } from "./asset-sorting.ts";
import { AssetType, AssetTypeValues } from "./asset-type.ts";


/**
 * Represents a query for assets with various filters and sorting options.
 * Giving a Context to the constructor will use it to extract query parameters from the request.
 */
export class AssetQuery {
  constructor(
    context: Context,
    public tags: string[],
    public types: AssetType[],
    public creators: Creator[],
    public licenses: CreatorLicenseType[],
    public sort: AssetSorting,
    public limit: number,
    public offset: number
  ) {
    // Extract query parameters from the context if available
    if (context) {

      const req = context.req;

      // Extract up to 20 tags from the free text parameter
      this.tags = this.tags ?? [];
      if (req.query("q")) {
        this.tags.push(...(req.query("q") ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 20));
      }

      // Get the type
      this.types = this.types ?? [];
      for (const type of [...(req.queries("type") ?? []), ...(req.queries("type[]") ?? [])]) {
        if (AssetTypeValues.is(type)) {
          this.types.push(type as AssetType);
        }
      }

      // Get creators
      this.creators = this.creators ?? [];
      for (const creator of [...(context.req.queries("creator") ?? []), ...(context.req.queries("creator[]") ?? [])]) {
        if (CreatorValues.is(creator)) {
          this.creators.push(creator as Creator);
        }
      }

      // Get license
      this.licenses = this.licenses ?? [];
      if (CreatorLicenseTypeValues.is(context.req.query("license"))) {
        this.licenses.push(context.req.query("license") as CreatorLicenseType);
      }

      // Sorting
      this.sort = this.sort ?? "popular";
      if (AssetSortingValues.is(context.req.query("sort"))) {
        this.sort = context.req.query("sort") as AssetSorting;
      }

      this.limit = this.limit ?? 48;
      this.offset = this.offset ?? Number.isSafeInteger(Number(context.req.query("offset") ?? 0)) ? Math.max(0, Math.min(Number(context.req.query("offset") ?? 0), 1000000)) : 0;
    }
  }
}

export function assetQueryFromRequest(c: Context): AssetQuery {

  // Select up to 20 non-empty tags from the query parameter
  const tags = (c.req.query("q") ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 20);


  const types = [
    ...(c.req.queries("type") ?? []),
    ...(c.req.queries("type[]") ?? [])]
    .map(assetTypeFromSlug)
    .filter((v): v is AssetType => v !== undefined);
  const selected = [...(c.req.queries("creator") ?? []), ...(c.req.queries("creator[]") ?? [])].map(creatorBySlug).filter((v) => v !== undefined).map((v) => v.id);
  const license = c.req.query("license") ?? "any";
  const sort = c.req.query("sort");
  const rawOffset = Number(c.req.query("offset") ?? 0);
  return new AssetQuery(
    tags,
    types,
    selected,
    license,
    isAssetSorting(sort) ? sort : "popular",
    48,
    Number.isSafeInteger(rawOffset) ? Math.max(0, Math.min(rawOffset, 1000000)) : 0
  );
}
const SORT_SQL: Record<AssetSorting, string> = {
  latest: "Asset.date DESC, Asset.id DESC", oldest: "Asset.date ASC, Asset.id ASC",
  popular: "(Asset.clicks * 1.0 / (MAX(julianday('now') - julianday(Asset.date), 0) + 1)) DESC, Asset.id DESC",
  random: "RANDOM()",
};
function buildFilters(query: AssetQuery, includeCreators: boolean) {
  const conditions = ["Asset.state = 1"];
  const params: InValue[] = [];
  for (const tag of query.tags) {
    conditions.push("EXISTS (SELECT 1 FROM Tag WHERE Tag.assetId = Asset.id AND Tag.tag = ?)");
    params.push(tag);
  }
  if (query.types.length) {
    conditions.push(`Asset.typeId IN (${query.types.map(() => "?").join(",")})`);
    params.push(...query.types);
  }
  if (includeCreators && query.creators.length) {
    conditions.push(`Asset.creatorId IN (${query.creators.map(() => "?").join(",")})`);
    params.push(...query.creators);
  }
  if (query.license === "public-domain" || query.license === "open") {
    const ids = creators.filter((c) => c.license === "public-domain" || (query.license === "open" && c.license === "open")).map((c) => c.id);
    conditions.push(`Asset.creatorId IN (${ids.map(() => "?").join(",") || "NULL"})`);
    params.push(...ids);
  }
  return { where: conditions.join(" AND "), params };
}
export function buildAssetQuerySql(query: AssetQuery) {
  const { where, params } = buildFilters(query, true);
  params.push(query.limit + 1, query.offset);
  return { sql: `SELECT Asset.* FROM Asset WHERE ${where} ORDER BY ${SORT_SQL[query.sort]} LIMIT ? OFFSET ?`, params };
}
export function buildCreatorCountSql(query: AssetQuery) {
  const { where, params } = buildFilters(query, false);
  return { sql: `SELECT Asset.creatorId, COUNT(*) AS count FROM Asset WHERE ${where} GROUP BY Asset.creatorId`, params };
}