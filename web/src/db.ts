import { createClient, type InValue } from "@libsql/client";
import { mkdirSync } from "node:fs";

if (!process.env.DB_URL) mkdirSync("./data", { recursive: true });
export const db = createClient({ url: process.env.DB_URL ?? "file:./data/3d1.db", authToken: process.env.DB_AUTH_TOKEN || undefined });
export async function runQuery(sql: string, args: InValue[] = []) {
  return (await db.execute({ sql, args })).rows;
}

// Statements are idempotent so both containers can start independently.
export async function migrate() {
  await db.batch([
    `CREATE TABLE IF NOT EXISTS Asset (
      id INTEGER PRIMARY KEY AUTOINCREMENT, creatorGivenId TEXT NOT NULL,
      creatorId INTEGER NOT NULL, url TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
      typeId INTEGER NOT NULL, thumbnail TEXT NOT NULL,
      date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, clicks INTEGER NOT NULL DEFAULT 0,
      state INTEGER NOT NULL DEFAULT 1, UNIQUE (creatorId, creatorGivenId)
    )`,
    `CREATE TABLE IF NOT EXISTS Tag (
      assetId INTEGER NOT NULL REFERENCES Asset(id) ON DELETE CASCADE,
      tag TEXT NOT NULL, PRIMARY KEY (assetId, tag)
    )`,
    "CREATE INDEX IF NOT EXISTS tag_lookup ON Tag(tag, assetId)",
    "CREATE INDEX IF NOT EXISTS asset_filter ON Asset(state, creatorId, typeId)",
    `CREATE TABLE IF NOT EXISTS ScrapeStatus (
      creatorId INTEGER PRIMARY KEY, lastChecked TEXT, lastSuccess TEXT,
      lastError TEXT, added INTEGER NOT NULL DEFAULT 0
    )`,
  ], "write");
}