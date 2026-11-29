import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { requireAdmin, csrfToken, safeEqual } from "./auth.ts";
import { InputError, getAsset, listAssets, parseAdminQuery, parseUpdate, updateAsset } from "./assets.ts";
import { AvailabilityPage, EditorList, EditorPage, EditorRow } from "./views.tsx";
import { runQuery } from "../db.ts";

export const admin = new Hono();
admin.use("*", requireAdmin);
admin.get("/", (c) => c.redirect("/admin/availability"));
admin.get("/availability", async (c) => {
  const rows = await runQuery("SELECT creatorId, lastChecked, lastAvailable, failedAttempts FROM CreatorAvailability ORDER BY failedAttempts DESC, creatorId ASC");
  return c.html(<AvailabilityPage rows={rows.map((row) => ({ creatorId: Number(row.creatorId), lastChecked: String(row.lastChecked ?? ""), lastAvailable: row.lastAvailable === null ? null : String(row.lastAvailable), failedAttempts: Number(row.failedAttempts) }))} />);
});
admin.get("/editor", async (c) => {
  const params = new URL(c.req.url).searchParams;
  const query = parseAdminQuery(params);
  const rows = await listAssets(query);
  let nextUrl: string | undefined;
  if (rows.length > query.limit) {
    params.set("offset", String(query.offset + query.limit));
    nextUrl = `/admin/editor?${params}`;
  }
  const list = <EditorList assets={rows.slice(0, query.limit)} nextUrl={nextUrl} token={csrfToken()} />;
  if (c.req.header("HX-Request") === "true") return c.html(list);
  return c.html(<EditorPage query={query}>{list}</EditorPage>);
});
admin.post("/editor/update", bodyLimit({ maxSize: 16384, onError: (c) => c.text("Request is too large.", 413) }), async (c) => {
  const body = await c.req.parseBody();
  if (c.req.header("Sec-Fetch-Site") === "cross-site" || typeof body.csrf !== "string" || !safeEqual(body.csrf, csrfToken())) return c.text("Invalid CSRF token.", 403);
  try {
    const update = parseUpdate(body);
    if (!await updateAsset(update)) return c.text("Asset not found.", 404);
    const asset = await getAsset(update.id);
    if (!asset) return c.text("Asset not found.", 404);
    if (c.req.header("HX-Request") === "true") return c.html(<EditorRow asset={asset} token={csrfToken()} updated />);
    return c.redirect(`/admin/editor?id%5B%5D=${update.id}`);
  } catch (error) {
    if (error instanceof InputError) return c.text(error.message, 400);
    if (error instanceof Error && /SQLITE_CONSTRAINT|UNIQUE constraint/i.test(error.message)) return c.text("Another asset already uses that URL.", 409);
    console.error("Admin update failed:", error);
    return c.text("Could not update the asset.", 500);
  }
});