import { Client } from "basic-ftp";
import { Readable } from "node:stream";
import { createHash } from "node:crypto";
import { load } from "cheerio";
import { db, migrate, runQuery } from "./db.ts";
import { AssetType, type AssetType as AssetTypeValue } from "./asset-types.ts";
import { creators, creatorBySlug, type Creator } from "./creators.ts";

type Candidate = { key: string; url: string; title: string; tags: string[]; type: AssetTypeValue; image: string };
type JsonObject = Record<string, any>;
const ambientTypes: Record<string, AssetTypeValue> = {
  Material: 1, Decal: 1, Atlas: 1, PlainTexture: 1, HDRI: 4, HDRIElement: 4,
  "3DModel": 2, SBSAR: 3, Substance: 3, SculptingBrush: 0, Terrain: 0, Brush: 0,
};

async function fetchUrl(url: string): Promise<Response> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error(`Not an HTTPS URL: ${url}`);
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { "User-Agent": "3Dassets.one indexer (+https://3dassets.one)" } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}
async function json(url: string): Promise<any> { return (await fetchUrl(url)).json(); }

async function* ambientCg(): AsyncGenerator<Candidate> {
  let url = "https://ambientcg.com/api/v2/full_json?limit=100&offset=0&include=displayData,tagData,imageData";
  const visited = new Set<string>();
  while (url && !visited.has(url) && visited.size < 200) {
    visited.add(url);
    const data = await json(url);
    if (!Array.isArray(data.foundAssets)) throw new Error("ambientCG returned an invalid asset list");
    for (const a of data.foundAssets) yield {
      key: String(a.assetId ?? ""), url: a.shortLink, title: a.displayName,
      tags: Array.isArray(a.tags) ? a.tags : [], type: ambientTypes[a.dataType] ?? AssetType.Other,
      image: a.previewImage?.["512-PNG"],
    };
    url = data.nextPageHttp ? String(data.nextPageHttp).replace(/^http:/, "https:") : "";
    if (url && new URL(url).hostname !== "ambientcg.com") throw new Error("Unexpected ambientCG pagination host");
  }
}

async function* polyHaven(): AsyncGenerator<Candidate> {
  const data = await json("https://api.polyhaven.com/assets");
  if (!data || Array.isArray(data) || typeof data !== "object") throw new Error("Poly Haven returned an invalid asset list");
  for (const [key, a] of Object.entries(data) as [string, JsonObject][]) yield {
    key, url: `https://polyhaven.com/a/${encodeURIComponent(key)}`, title: a.name,
    tags: Array.isArray(a.tags) ? a.tags : [], type: ({ 0: 4, 1: 1, 2: 2 } as Record<number, AssetTypeValue>)[a.type] ?? 0,
    image: `https://cdn.polyhaven.com/asset_img/thumbs/${encodeURIComponent(key)}.png?height=512`,
  };
}

async function* threeDTextures(): AsyncGenerator<Candidate> {
  for (let page = 1; page <= 200; page++) {
    const response = await fetch(`https://3dtextures.me/wp-json/wp/v2/posts?_embed&per_page=100&page=${page}&orderby=date`, { signal: AbortSignal.timeout(30000) });
    if (response.status === 400 && page > 1) return;
    if (!response.ok) throw new Error(`3D Textures: HTTP ${response.status}`);
    const posts = await response.json() as JsonObject[];
    if (!Array.isArray(posts)) throw new Error("3D Textures returned an invalid asset list");
    if (!posts.length) return;
    for (const p of posts) {
      const media = p._embedded?.["wp:featuredmedia"]?.[0];
      yield { key: String(p.id), url: p.link, title: String(p.title?.rendered ?? "").replace(/<[^>]*>/g, ""),
        tags: (p._embedded?.["wp:term"] ?? []).flat().map((t: JsonObject) => t.name).filter((t: unknown) => typeof t === "string"),
        type: AssetType.PbrMaterial, image: media?.media_details?.sizes?.square?.source_url ?? media?.source_url ?? p.jetpack_featured_media_url };
    }
  }
}

async function* tex1Feed(creator: Creator): AsyncGenerator<Candidate> {
  const base = new URL(creator.url);
  const list = await (await fetchUrl(new URL("/tex1-list.php", base).href)).text();
  const urls = [...new Set(list.split(",").map((url) => url.trim()).filter(Boolean))];
  if (!urls.length) throw new Error(`${creator.name} returned an empty asset list`);
  for (const rawUrl of urls) {
    const url = new URL(rawUrl, base);
    if (url.protocol !== "https:" || (url.hostname !== base.hostname && url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, ""))) continue;
    if ((await runQuery("SELECT id FROM Asset WHERE url = ?", [url.href])).length) continue;
    const html = await (await fetchUrl(url.href)).text();
    const $ = load(html);
    const metadata = new Map<string, string>();
    $("meta").each((_index, element) => {
      const name = $(element).attr("property") ?? $(element).attr("name");
      const content = $(element).attr("content");
      if (name && content) metadata.set(name.toLowerCase(), content);
    });
    const type = metadata.get("tex1:type") ?? "";
    const mappedType = type.startsWith("pbr-") ? AssetType.PbrMaterial : type.startsWith("sbsar-") ? AssetType.SubstanceMaterial : type.startsWith("hdri-") ? AssetType.Hdri : type.startsWith("3d-") ? AssetType.Model3d : AssetType.Other;
    const image = metadata.get("tex1:preview-image");
    yield { key: url.href, url: url.href, title: metadata.get("tex1:name") ?? metadata.get("og:title") ?? "",
      tags: (metadata.get("tex1:tags") ?? "").split(","), type: mappedType, image: image ? new URL(image, url).href : "" };
  }
}

export function normalizeTags(values: string[]): string[] {
  return [...new Set(values.flatMap((v) => v.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter(Boolean))];
}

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

const adapters: Record<string, () => AsyncGenerator<Candidate>> = {
  ambientcg: ambientCg, polyhaven: polyHaven, "3d-textures": threeDTextures,
  sharetextures: () => tex1Feed(creatorBySlug("sharetextures")!),
  texturecan: () => tex1Feed(creatorBySlug("texturecan")!),
};
export async function scrapeCreator(creator: Creator, limit: number): Promise<number> {
  let added = 0;
  let failures = 0;
  try {
    for await (const candidate of adapters[creator.slug]!()) {
      try { if (await indexCandidate(candidate, creator)) added++; }
      catch (error) { failures++; console.error(`${creator.slug}: ${candidate.key}:`, error); }
      if (added >= limit || failures >= 10) break;
    }
    if (failures) throw new Error(`${failures} asset(s) failed; they will be retried`);
    await runQuery(`INSERT INTO ScrapeStatus (creatorId, lastChecked, lastSuccess, lastError, added) VALUES (?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL, ?)
      ON CONFLICT(creatorId) DO UPDATE SET lastChecked=CURRENT_TIMESTAMP, lastSuccess=CURRENT_TIMESTAMP, lastError=NULL, added=excluded.added`, [creator.id, added]);
    console.log(`${creator.name}: indexed ${added} assets`);
    return added;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await runQuery(`INSERT INTO ScrapeStatus (creatorId, lastChecked, lastError, added) VALUES (?, CURRENT_TIMESTAMP, ?, ?)
      ON CONFLICT(creatorId) DO UPDATE SET lastChecked=CURRENT_TIMESTAMP, lastError=excluded.lastError, added=excluded.added`, [creator.id, message, added]);
    throw error;
  }
}

async function main() {
  const requested = process.argv[2] ?? process.env.SCRAPE_CREATOR ?? "all";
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