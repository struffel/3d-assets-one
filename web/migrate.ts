import { runQuery } from "./db.ts";

await runQuery(`
  CREATE TABLE IF NOT EXISTS Asset (
    id INTEGER PRIMARY KEY,
    typeId INTEGER NOT NULL,
    title TEXT NOT NULL,
    clicks INTEGER NOT NULL DEFAULT 0,
    date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

console.log("Migration complete");