import type { Child } from "hono/jsx";
import { getThumbnailUrl } from "../asset/asset.ts";
import { AssetType, assetTypeTitle } from "../asset/asset-type.ts";
import { creators, creatorById } from "../creator/creator.ts";
import { statuses, sortings, type AdminQuery, type EditorAsset } from "./assets.ts";

export type Availability = { creatorId: number; lastChecked: string; lastAvailable: string | null; failedAttempts: number };

function AdminLayout({ children, page }: { children: Child; page: "editor" | "availability" }) {
  return <html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{page === "editor" ? "Asset editor" : "Creator availability"} - 3Dassets.one</title>
    <link rel="stylesheet" href={`/css/page/${page}.css`} /><link rel="stylesheet" href="/css/component/admin-header.css" />
    <script src="/htmx.min.js" defer></script><script src="/js/admin.js" defer></script></head><body>
    <header><span class="logo"><span style="color:#CB6CE6;">3D</span><span>assets</span><span style="color:#7ED957;">.</span><span>one</span></span>
      <nav class="navbar"><a class="prominent-link" href="/admin/availability">Availability</a><a class="prominent-link" href="/admin/editor">Editor</a></nav></header>{children}</body></html>;
}
export function AvailabilityPage({ rows }: { rows: Availability[] }) {
  return <AdminLayout page="availability"><table><thead><tr><th>Creator</th><th>Last Checked</th><th>Last Available</th><th>Failed Attempts</th></tr></thead>
    <tbody>{rows.map((row) => <tr><td>{creatorById(row.creatorId)?.name ?? `Creator ${row.creatorId}`}</td><td>{row.lastChecked ?? ""}</td><td>{row.lastAvailable ?? ""}</td><td>{row.failedAttempts}</td></tr>)}</tbody></table>
    {!rows.length && <p>No scraper attempts have been recorded yet.</p>}</AdminLayout>;
}
export function EditorRow({ asset, token, updated = false }: { asset: EditorAsset; token: string; updated?: boolean }) {
  return <form class="editor-row" method="post" action="/admin/editor/update" hx-post="/admin/editor/update" hx-swap="outerHTML">
    <input type="hidden" name="csrf" value={token} />
    <div class="editor-row-thumbnail"><a href={`/go/${asset.id}`} target="_blank" rel="noopener noreferrer"><img height="48" width="48" class="asset-image" alt={asset.title} src={getThumbnailUrl(asset)} /></a></div>
    <div class="editor-row-id"><input aria-label="Asset ID" readonly type="text" name="id" value={asset.id} /></div>
    <div class="editor-row-title"><input aria-label="Title" required maxlength={500} type="text" name="title" value={asset.title} /></div>
    <div class="editor-row-tags"><input aria-label="Tags" maxlength={5000} type="text" name="tagString" value={asset.tags} /></div>
    <div class="editor-row-url"><input aria-label="URL" required maxlength={2048} type="url" name="url" value={asset.url} /></div>
    <div class="editor-row-date"><input aria-label="Date" required step="1" type="datetime-local" name="date" value={asset.date.replace(" ", "T").slice(0, 19)} /></div>
    <div class="editor-row-status"><select aria-label="Status" name="status">{statuses.map((status) => <option value={status.value} selected={asset.state === status.value}>{status.name}</option>)}</select></div>
    <div class="editor-row-type"><select aria-label="Type" name="type">{Object.values(AssetType).map((type) => <option value={type} selected={asset.typeId === type}>{assetTypeTitle(type)}</option>)}</select></div>
    <div class="editor-row-update"><button type="submit">Update</button></div><div class="updated-message" data-update-message role="status">{updated ? "Updated!" : ""}</div>
  </form>;
}
export function EditorList({ assets, nextUrl, token }: { assets: EditorAsset[]; nextUrl?: string; token: string }) {
  return <>{assets.map((asset) => <EditorRow asset={asset} token={token} />)}
    {nextUrl ? <><div id="load-more" style="width:1px;height:1px;opacity:0;transform:translateY(-650px)" hx-get={nextUrl} hx-trigger="intersect once" hx-swap="outerHTML"></div><noscript><a href={nextUrl}>Next page</a></noscript></>
      : <div id="end-reached" class="results-end-text">End of results.</div>}</>;
}
export function EditorPage({ query, children }: { query: AdminQuery; children: Child }) {
  return <AdminLayout page="editor"><form id="editor-form" action="/admin/editor" method="get" hx-get="/admin/editor" hx-target="main" hx-trigger="submit,change,input changed delay:200ms from:#id-input" hx-swap="innerHTML" hx-push-url="true">
    <label for="creator-select">Creator: </label><select id="creator-select" name="creator[]"><option value=""></option>{creators.map((creator) => <option value={creator.slug} selected={query.creator === creator.slug}>{creator.name}</option>)}</select>{" "}
    <label for="id-input">Asset ID: </label><input id="id-input" type="number" min="1" name="id[]" placeholder="assetId" value={query.id} />{" "}
    <label for="sort-select">Sort by: </label><select id="sort-select" name="sort">{Object.keys(sortings).map((sort) => <option value={sort} selected={query.sort === sort}>{sort}</option>)}</select>{" "}
    <label for="status-select">Status: </label><select id="status-select" name="status"><option value=""></option>{statuses.map((s) => <option value={s.value} selected={query.status === String(s.value)}>{s.name}</option>)}</select>{" "}
    <noscript><button type="submit">Search</button></noscript><hr /></form>
    <main class="editor-main">{children}</main></AdminLayout>;
}