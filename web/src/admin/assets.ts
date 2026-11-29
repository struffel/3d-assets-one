import type { InValue } from "@libsql/client";
import { db, runQuery } from "../db.ts";
import { creatorBySlug } from "../creator/creator.ts";
import { normalizeTags } from "../tags.ts";
import type { AssetType } from "../asset/asset-type.ts";

export const statuses = [
  { value: -1, name: "MANUALLY_BLOCKED" }, { value: 0, name: "PENDING" }, { value: 1, name: "ACTIVE" },
  { value: -2, name: "VALIDATION_FAILED_RECENTLY" }, { value: -3, name: "VALIDATION_FAILED_PERMANENTLY" },
] as const;
export const sortings = {
  popular: "(Asset.clicks * 1.0 / (MAX(julianday('now') - julianday(Asset.date), 0) + 1)) DESC, Asset.id DESC",
  latest: "Asset.date DESC, Asset.id DESC", oldest: "Asset.date ASC, Asset.id ASC", random: "RANDOM()",
  "most-clicked": "Asset.clicks DESC, Asset.id DESC", "least-clicked": "Asset.clicks ASC, Asset.id DESC",
  "most-tagged": "(SELECT COUNT(*) FROM Tag WHERE Tag.assetId=Asset.id) DESC, Asset.id DESC",
  "least-tagged": "(SELECT COUNT(*) FROM Tag WHERE Tag.assetId=Asset.id) ASC, Asset.id DESC",
  "oldest-validation-success": "Asset.lastSuccessfulValidation ASC, Asset.id DESC",
  "latest-validation-success": "Asset.lastSuccessfulValidation DESC, Asset.id DESC",
} as const;
type Sort = keyof typeof sortings;
export type AdminQuery = { creator: string; id: string; status: string; sort: Sort; offset: number; limit: number };
export type EditorAsset = { id: number; title: string; tags: string; url: string; date: string; state: number; typeId: AssetType; creatorId: number; thumbnail: string; clicks: number };

export function parseAdminQuery(params: URLSearchParams): AdminQuery {
  const sort = params.get("sort") ?? "popular";
  const offset = Number(params.get("offset") ?? 0);
  return { creator: params.get("creator[]") ?? params.get("creator") ?? "", id: params.get("id[]") ?? params.get("id") ?? "",
    status: params.get("status") ?? "", sort: Object.hasOwn(sortings, sort) ? sort as Sort : "popular",
    offset: Number.isSafeInteger(offset) ? Math.max(0, Math.min(offset, 1000000)) : 0, limit: 50 };
}
const selectAsset = `SELECT Asset.*, COALESCE((SELECT GROUP_CONCAT(tag, ' ') FROM Tag WHERE Tag.assetId = Asset.id), '') AS tags FROM Asset`;
function mapAsset(row: Record<string, unknown>): EditorAsset {
  return { id: Number(row.id), title: String(row.title), tags: String(row.tags), url: String(row.url), date: String(row.date),
    state: Number(row.state), typeId: Number(row.typeId) as AssetType, creatorId: Number(row.creatorId), thumbnail: String(row.thumbnail), clicks: Number(row.clicks) };
}
export async function listAssets(query: AdminQuery): Promise<EditorAsset[]> {
  const where: string[] = [];
  const args: InValue[] = [];
  if (query.creator) {
    const creator = creatorBySlug(query.creator);
    where.push("Asset.creatorId = ?"); args.push(creator?.id ?? -1);
  }
  if (query.id) {
    where.push("Asset.id = ?"); args.push(/^\d+$/.test(query.id) && Number.isSafeInteger(Number(query.id)) ? Number(query.id) : -1);
  }
  if (query.status) {
    where.push("Asset.state = ?"); args.push(statuses.some((s) => String(s.value) === query.status) ? Number(query.status) : -999);
  }
  args.push(query.limit + 1, query.offset);
  const rows = await runQuery(`${selectAsset} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${sortings[query.sort]} LIMIT ? OFFSET ?`, args);
  return rows.map(mapAsset);
}
export async function getAsset(id: number): Promise<EditorAsset | undefined> {
  const rows = await runQuery(`${selectAsset} WHERE Asset.id = ?`, [id]);
  return rows[0] ? mapAsset(rows[0]) : undefined;
}

export class InputError extends Error {}
export type UpdateAsset = { id: number; title: string; url: string; date: string; state: number; typeId: number; tags: string[] };
export function parseUpdate(body: Record<string, string | File | (string | File)[]>): UpdateAsset {
  const text = (key: string) => typeof body[key] === "string" ? body[key] as string : "";
  const rawId = text("id"), title = text("title").trim(), url = text("url").trim(), date = text("date"), state = text("status"), type = text("type"), tags = text("tagString");
  const id = Number(rawId);
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id < 1) throw new InputError("Invalid asset ID.");
  if (!title || title.length > 500) throw new InputError("Title must contain 1–500 characters.");
  try { const parsed = new URL(url); if (url.length > 2048 || !["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error(); }
  catch { throw new InputError("Enter a valid HTTP or HTTPS URL without credentials."); }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(date)) throw new InputError("Enter a valid date and time.");
  const canonicalDate = date.length === 16 ? `${date}:00` : date;
  const parsedDate = new Date(`${canonicalDate}Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 19) !== canonicalDate) throw new InputError("Enter a valid date and time.");
  if (!statuses.some((s) => String(s.value) === state)) throw new InputError("Invalid status.");
  if (!/^[0-4]$/.test(type)) throw new InputError("Invalid asset type.");
  if (tags.length > 5000) throw new InputError("Tags are too long.");
  return { id, title, url, date: canonicalDate.replace("T", " "), state: Number(state), typeId: Number(type), tags: normalizeTags([tags]) };
}
export async function updateAsset(asset: UpdateAsset): Promise<boolean> {
  const tx = await db.transaction("write");
  try {
    const result = await tx.execute({ sql: "UPDATE Asset SET title=?, url=?, date=?, state=?, typeId=? WHERE id=? RETURNING id",
      args: [asset.title, asset.url, asset.date, asset.state, asset.typeId, asset.id] });
    if (!result.rows.length) { await tx.rollback(); return false; }
    await tx.execute({ sql: "DELETE FROM Tag WHERE assetId=?", args: [asset.id] });
    for (const tag of asset.tags) await tx.execute({ sql: "INSERT INTO Tag (assetId, tag) VALUES (?, ?)", args: [asset.id, tag] });
    await tx.commit();
    return true;
  } catch (error) { await tx.rollback(); throw error; }
}