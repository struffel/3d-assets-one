import { Client } from "basic-ftp";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";
import { db, migrate, runQuery } from "./db.ts";
import { creators, creatorBySlug, type Creator } from "./creator/creator.ts";
import { normalizeTags } from "./tags.ts";
import { adapters } from "./scrapers/index.ts";
import { fetchUrl, type Candidate } from "./scrapers/shared.ts";
export { normalizeTags } from "./tags.ts";

async function uploadImage(candidate: Candidate, creator: Creator): Promise<string> {
  if (!candidate.image) throw new Error("Missing thumbnail URL");
  const response = await fetchUrl(candidate.image);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > 15 * 1024 * 1024) throw new Error("Thumbnail exceeds 15 MB");
  const ext = data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? "png"
    : data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff ? "jpg"
    : data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP" ? "webp" : null;
  if (!ext) throw new Error("Unsupported thumbnail format");
  const hash = createHash("sha256").update(`${creator.id}:${candidate.key}`).digest("hex");
  const path = `${creator.slug}/${hash}.${ext}`;
  const ftp = new Client(30000);
  try {
    await ftp.access({ host: process.env.FTP_HOST ?? "localhost", port: Number(process.env.FTP_PORT ?? 2121),
      user: process.env.FTP_USER ?? "thumbnails", password: process.env.FTP_PASSWORD ?? "development",
      secure: process.env.FTP_SECURE === "true" });
    await ftp.ensureDir(creator.slug);
    await ftp.uploadFrom(Readable.from(data), `${hash}.${ext}`);
  } finally { ftp.close(); }
  return path;
}

async function indexCandidate(candidate: Candidate, creator: Creator): Promise<boolean> {
  if (!candidate.key || !candidate.title || !candidate.url || new URL(candidate.url).protocol !== "https:") throw new Error("Invalid asset metadata");
  const exists = await runQuery("SELECT id FROM Asset WHERE (creatorId = ? AND creatorGivenId = ?) OR url = ?", [creator.id, candidate.key, candidate.url]);
  if (exists.length) return false;
  // Upload first: a failed upload must never create a permanently broken asset.
  const thumbnail = await uploadImage(candidate, creator);
  const tx = await db.transaction("write");
  try {
    const result = await tx.execute({ sql: "INSERT INTO Asset (creatorGivenId, creatorId, url, title, typeId, thumbnail) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id", args: [candidate.key, creator.id, candidate.url, candidate.title, candidate.type, thumbnail] });
    if (!result.rows.length) { await tx.commit(); return false; }
    const id = Number(result.rows[0]!.id);
    for (const tag of normalizeTags([...candidate.tags, candidate.title, creator.slug, creator.name])) {
      await tx.execute({ sql: "INSERT OR IGNORE INTO Tag (assetId, tag) VALUES (?, ?)", args: [id, tag] });
    }
    await tx.commit();
    return true;
  } catch (error) { await tx.rollback(); throw error; }
}

export async function scrapeCreator(creator: Creator, limit: number): Promise<number> {
  let added = 0;
  let failures = 0;
  await runQuery(`INSERT INTO CreatorAvailability (creatorId, lastChecked, failedAttempts) VALUES (?, CURRENT_TIMESTAMP, 0)
    ON CONFLICT(creatorId) DO UPDATE SET lastChecked=CURRENT_TIMESTAMP`, [creator.id]);
  try {
    const isIndexed = async (key: string, url: string) => (await runQuery(
      "SELECT id FROM Asset WHERE (creatorId = ? AND creatorGivenId = ?) OR url = ?", [creator.id, key, url],
    )).length > 0;
    for await (const candidate of adapters[creator.slug]!(isIndexed)) {
      try { if (await indexCandidate(candidate, creator)) added++; }
      catch (error) { failures++; console.error(`${creator.slug}: ${candidate.key}:`, error); }
      if (added >= limit || failures >= 10) break;
    }
    if (failures) throw new Error(`${failures} asset(s) failed; they will be retried`);
    await db.batch([
      { sql: `INSERT INTO ScrapeStatus (creatorId, lastChecked, lastSuccess, lastError, added) VALUES (?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL, ?)
        ON CONFLICT(creatorId) DO UPDATE SET lastChecked=CURRENT_TIMESTAMP, lastSuccess=CURRENT_TIMESTAMP, lastError=NULL, added=excluded.added`, args: [creator.id, added] },
      { sql: "UPDATE CreatorAvailability SET lastAvailable=CURRENT_TIMESTAMP, failedAttempts=0 WHERE creatorId=?", args: [creator.id] },
    ], "write");
    console.log(`${creator.name}: indexed ${added} assets`);
    return added;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db.batch([
      { sql: `INSERT INTO ScrapeStatus (creatorId, lastChecked, lastError, added) VALUES (?, CURRENT_TIMESTAMP, ?, ?)
        ON CONFLICT(creatorId) DO UPDATE SET lastChecked=CURRENT_TIMESTAMP, lastError=excluded.lastError, added=excluded.added`, args: [creator.id, message, added] },
      { sql: "UPDATE CreatorAvailability SET failedAttempts=failedAttempts + 1 WHERE creatorId=?", args: [creator.id] },
    ], "write");
    throw error;
  }
}

async function main() {
  const requested = process.argv.slice(2).find((arg) => arg !== "--once") ?? process.env.SCRAPE_CREATOR ?? "all";
  const selected = requested === "all" ? creators.filter((c) => c.supported) : [creatorBySlug(requested)].filter((c): c is Creator => !!c && !!c.supported);
  if (!selected.length) throw new Error(`Unknown creator: ${requested}`);
  const configuredLimit = Number(process.env.SCRAPE_LIMIT ?? 25);
  const limit = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? Math.min(configuredLimit, 500) : 25;
  const interval = Math.max(60, Number(process.env.SCRAPE_INTERVAL_SECONDS ?? 3600) || 3600);
  const once = process.argv.includes("--once") || process.env.SCRAPE_ONCE === "true";
  await migrate();
  do {
    let failed = false;
    for (const creator of selected) {
      try { await scrapeCreator(creator, limit); }
      catch (error) { failed = true; console.error(`Scrape failed for ${creator.name}:`, error); }
    }
    if (once) { db.close(); if (failed) process.exitCode = 1; return; }
    await Bun.sleep(interval * 1000);
  } while (true);
}
if (import.meta.main) main().catch((error) => { console.error(error); process.exitCode = 1; });