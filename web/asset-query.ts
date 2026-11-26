// asset-query.ts
import type { Context } from "hono";
import { isAssetType, type AssetType } from "./asset-types.ts";
import { isAssetSorting, type AssetSorting } from "./asset-sorting.ts";
import type { InValue } from "@libsql/client";


export type AssetQuery = {
  tags: string[];
  types: AssetType[];
  sort: AssetSorting;
  limit: number;
  offset: number;
};

export function assetQueryFromRequest(c: Context): AssetQuery {
  const rawQ = c.req.query("q") ?? "";
  const tags = rawQ.split(/[\s,]+/).filter((tag) => tag.length > 0);

  const types = (c.req.queries("type") ?? []).filter(isAssetType);

  const sortParam = c.req.query("sort");
  const sort = isAssetSorting(sortParam) ? sortParam : "latest";

  const limit = Math.min(Number(c.req.query("limit") ?? 150), 500);
  const offset = Number(c.req.query("offset") ?? 0);

  return { tags, types, sort, limit, offset };
}

const SORT_SQL: Record<AssetQuery["sort"], string> = {
  latest: "Asset.date DESC",
  popular: "Asset.clicks DESC",
  oldest: "Asset.date ASC",
};

export function buildAssetQuerySql(query: AssetQuery): { sql: string; params: InValue[] } {
  const conditions: string[] = [];
  const params: InValue[] = [];

  for (const tag of query.tags) {
    conditions.push("EXISTS (SELECT 1 FROM Tag WHERE Tag.assetId = Asset.id AND Tag.tag = ?)");
    params.push(tag);
  }

  if (query.types.length > 0) {
    const placeholders = query.types.map(() => "?").join(", ");
    conditions.push(`Asset.type IN (${placeholders})`);
    params.push(...query.types);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const sql = `
    SELECT Asset.id, Asset.title, Asset.clicks
    FROM Asset
    ${whereClause}
    ORDER BY ${SORT_SQL[query.sort]}
    LIMIT ? OFFSET ?
  `;
  params.push(query.limit, query.offset);

  return { sql, params };
}

