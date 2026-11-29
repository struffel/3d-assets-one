import type { Child } from "hono/jsx";
import { type StoredAsset, getThumbnailUrl } from "./asset.ts";
import { AssetType, assetTypeSlug, assetTypeTitle } from "./asset-types.ts";
import { type AssetQuery } from "./asset-query.ts";
import { creators, creatorById } from "./creators.ts";

export function Layout({ children, title = "Find free 3D assets" }: { children: Child; title?: string }) {
  return <html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="Find free materials, 3D models and HDRIs from independent creators." />
    <title>{title} — 3Dassets.one</title><link rel="stylesheet" href="/style.css" /><script src="/htmx.min.js" defer></script></head>
    <body><header class="topbar"><a class="brand" href="/">3Dassets<span>.one</span></a><nav aria-label="Main navigation"><a href="/">Browse</a><a href="/about-creators">Creators</a><a href="/about-site">About</a></nav></header>
      {children}<footer>Built for 3D artists. Assets belong to their respective creators. <a href="/about-site">About this project</a></footer></body></html>;
}

export function SearchForm({ query }: { query: AssetQuery }) {
  return <aside class="filters"><div class="filters-heading"><div><p class="eyebrow">EXPLORE THE COLLECTION</p><h2>Find your next asset.</h2></div><a href="/">Reset</a></div>
    <form action="/" method="get" hx-get="/" hx-target="#results" hx-swap="innerHTML" hx-trigger="input changed delay:350ms from:#search, change, submit" hx-push-url="true">
      <label for="search">Search tags</label><input id="search" type="search" name="q" value={query.tags.join(" ")} placeholder="e.g. stone, fabric, sky" autocomplete="off" />
      <label for="license">License</label><select id="license" name="license"><option value="any" selected={query.license === "any"}>All licenses</option><option value="public-domain" selected={query.license === "public-domain"}>Public domain / CC0</option><option value="open" selected={query.license === "open"}>Open licenses</option></select>
      <label for="creator">Creator <small>select multiple</small></label><select id="creator" name="creator" multiple size={creators.length}>{creators.map((creator) => <option value={creator.slug} selected={query.creators.includes(creator.id)}>{creator.name}</option>)}</select>
      <label for="type">Asset type <small>select multiple</small></label><select id="type" name="type" multiple size={5}>{Object.values(AssetType).map((type) => <option value={assetTypeSlug(type)} selected={query.types.includes(type)}>{assetTypeTitle(type)}</option>)}</select>
      <label for="sort">Sort by</label><select id="sort" name="sort">{["latest", "popular", "oldest", "random"].map((sort) => <option value={sort} selected={query.sort === sort}>{sort[0]!.toUpperCase() + sort.slice(1)}</option>)}</select>
      <button type="submit">Search assets</button><p class="hint">Hold Ctrl or ⌘ to select more than one option.</p>
    </form></aside>;
}

export function AssetList({ assets, nextUrl }: { assets: StoredAsset[]; nextUrl?: string }) {
  return <><div class="result-heading"><div><p class="eyebrow">A WORLD OF RESOURCES</p><h1>Free 3D assets<span>.</span></h1><p>Materials, models and HDRIs from creators around the web.</p></div></div>
    {assets.length ? <div class="asset-grid">{assets.map((asset) => <article class="asset-card"><a class="asset-image" href={`/go/${asset.id}`} target="_blank" rel="noopener noreferrer"><img src={getThumbnailUrl(asset)} alt="" loading="lazy" /></a><div class="asset-info"><a class="asset-title" href={`/go/${asset.id}`} target="_blank" rel="noopener noreferrer">{asset.title}</a><div class="asset-meta"><span>{creatorById(asset.creatorId)?.name ?? "Unknown creator"}</span><span>{assetTypeTitle(asset.typeId)}</span></div></div></article>)}</div>
      : <div class="empty"><h2>No assets found</h2><p>Try different filters, or run the scraper to populate the collection.</p><a href="/">Clear filters</a></div>}
    {nextUrl && <div class="pagination"><a class="button" href={nextUrl}>Next page →</a></div>}</>;
}

export function AboutSite() {
  return <Layout title="About"><main class="text-page"><p class="eyebrow">ABOUT THE PROJECT</p><h1>Good assets, easier to find.</h1><p>3Dassets.one brings free 3D resources from independent creators together in one searchable collection.</p><p>We index links to assets, not the assets themselves. Follow a result to the creator’s website to download it. Always check the creator’s license before using an asset.</p><a href="/">← Browse assets</a></main></Layout>;
}
export function AboutCreators() {
  return <Layout title="Creators"><main class="text-page"><p class="eyebrow">THE PEOPLE BEHIND THE WORK</p><h1>Meet the creators.</h1><p>These are the sites currently supported by this index. Licensing can change, so please check the source before use.</p><div class="creator-list">{creators.map((c) => <article><h2><a href={c.url}>{c.name} ↗</a></h2><p>{c.license === "public-domain" ? "Public domain / CC0" : "See creator’s terms"}{c.licenseUrl && <> · <a href={c.licenseUrl}>License information</a></>}</p></article>)}</div></main></Layout>;
}