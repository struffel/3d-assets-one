import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createMiddleware } from "hono/factory";

const digest = (value: string) => createHash("sha256").update(value).digest();
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}
export function csrfToken(): string {
  return createHmac("sha256", process.env.ADMIN_PASSWORD ?? "").update("3dassets.one admin update v1").digest("hex");
}

export const requireAdmin = createMiddleware(async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return c.text("Admin access is disabled: set ADMIN_PASSWORD.", 503);

  const header = c.req.header("Authorization") ?? "";
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header);
  let username = "";
  let supplied = "";
  if (match && header.length <= 8192) {
    const decoded = Buffer.from(match[1]!, "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator >= 0) { username = decoded.slice(0, separator); supplied = decoded.slice(separator + 1); }
  }
  // Compare fixed-length hashes, including for invalid usernames.
  const validUser = safeEqual(username, "admin");
  const validPassword = safeEqual(supplied, password);
  if (!validUser || !validPassword) {
    c.header("WWW-Authenticate", 'Basic realm="3Dassets.one admin", charset="UTF-8"');
    return c.text("Authentication required.", 401);
  }
  await next();
});