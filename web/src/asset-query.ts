import type { Context } from "hono";
import type { InValue } from "@libsql/client";
import { assetTypeFromSlug, type AssetType } from "./asset-types.ts";
import { creatorBySlug, creators } from "./creators.ts";
import { isAssetSorting, type AssetSorting } from "./asset-sorting.ts";

export type AssetQuery = { tags: string[]; types: AssetType[]; creators: number[]; license: string; sort: AssetSorting; limit: number; offset: number };
export function assetQueryFromRequest(c: Context): AssetQuery {
  const tags = (c.req.query("q") ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 20);
  const types = [...(c.req.queries("type") ?? []), ...(c.req.queries("type[]") ?? [])].map(assetTypeFromSlug).filter((v): v is AssetType => v !== undefined);
  const selected = [...(c.req.queries("creator") ?? []), ...(c.req.queries("creator[]") ?? [])].map(creatorBySlug).filter((v) => v !== undefined).map((v) => v.id);
  const license = c.req.query("license") ?? "any";
  const sort = c.req.query("sort");
  const rawOffset = Number(c.req.query("offset") ?? 0);
  return { tags, types, creators: selected, license, sort: isAssetSorting(sort) ? sort : "popular", limit: 48, offset: Number.isSafeInteger(rawOffset) ? Math.max(0, Math.min(rawOffset, 1000000)) : 0 };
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