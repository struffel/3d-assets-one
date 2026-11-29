import { db, migrate } from "./db.ts";
await migrate();
console.log("Database ready");
db.close();