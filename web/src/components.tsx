import type { Child } from "hono/jsx";
import { type StoredAsset, getThumbnailUrl } from "./asset/asset.ts";
import { AssetType, assetTypeSlug, assetTypeTitle } from "./asset/asset-type.ts";
import type { AssetQuery } from "./asset/asset-query.ts";
import { creators, creatorById } from "./creator/creator.ts";

type Counts = Record<number, number>;

export function Layout({ children, page }: { children: Child; page: "index" | "about-site" | "about-creators" }) {
  return <html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>3Dassets.one - The asset search engine</title>
    <link rel="stylesheet" href={`/css/page/${page}.css`} /><link rel="stylesheet" href="/css/component/header.css" /><link rel="stylesheet" href="/css/component/footer.css" />
    <link rel="apple-touch-icon" sizes="180x180" href="/static/favicon/apple-touch-icon.png" />
    <link rel="icon" type="image/png" sizes="32x32" href="/static/favicon/favicon-32x32.png" />
    <link rel="icon" type="image/png" sizes="16x16" href="/static/favicon/favicon-16x16.png" />
    <link rel="manifest" href="/static/favicon/site.webmanifest" /><link rel="shortcut icon" href="/static/favicon/favicon.ico" />
    <meta name="theme-color" content="#ffffff" /><script src="/htmx.min.js" defer></script></head><body>{children}</body></html>;
}
export function Header() {
  return <header><div class="logo"><span style="color:#CB6CE6;">3D</span><span>assets</span><span style="color:#7ED957;">.</span><span>one</span></div>
    <div class="logo-slogan">The 3D Asset Search Engine<br />by <a class="subtle-link" href="https://ambientCG.com">ambientCG</a></div>
    <nav class="navbar"><a class="prominent-link" href="/">Assets</a><a class="prominent-link" href="/about-creators">Creators</a><a class="prominent-link" href="/about-site">About</a></nav></header>;
}
export function Footer() {
  return <footer><p><a class="subtle-link" href="https://patreon.com/ambientCG">Patreon</a> &nbsp;•&nbsp; <a class="subtle-link" href="https://github.com/struffel/3d-assets-one">GitHub</a> &nbsp;•&nbsp; <a class="subtle-link" href="https://docs.ambientCG.com/legal">Imprint</a></p></footer>;
}
export function CreatorSelect({ query, counts, outOfBand = false }: { query: AssetQuery; counts: Counts; outOfBand?: boolean }) {
  return <select size={creators.length} id="multi-select-creator" class="multi-select" name="creator[]" multiple hx-swap-oob={outOfBand ? "true" : undefined}>
    {creators.map((creator) => <option class="form-option" id={`creator-option-${creator.id}`} value={creator.slug} selected={query.creators.includes(creator.id)} style={`--creator-icon: url('/static/creator/${creator.id}.png');`}>
      {creator.name} <span id={`creator-count-${creator.id}`} data-count={counts[creator.id] ?? 0} class="creator-count">({counts[creator.id] ?? 0})</span>
    </option>)}
  </select>;
}
export function SearchForm({ query, counts }: { query: AssetQuery; counts: Counts }) {
  return <nav id="asset-filters"><Header /><form id="asset-filters-form" action="/" method="get" hx-get="/" hx-target="main" hx-trigger="input changed delay:100ms from:#search, change, submit" hx-swap="innerHTML" hx-push-url="true">
    <label class="form-label" for="search">Tags</label><input id="search" class="text-input" type="text" name="q" value={query.tags.join(" ")} placeholder="tags..." />
    <label class="form-label" for="select-license-type">License</label><select name="license" id="select-license-type"><option value="any" selected={query.license === "any"}>Any License</option><option value="open" selected={query.license === "open"}>Open License</option><option value="public-domain" selected={query.license === "public-domain"}>Public Domain Only</option></select>
    <label class="form-label" for="multi-select-creator">Site</label><CreatorSelect query={query} counts={counts} />
    <label class="form-label" for="select-type">Type</label><select id="select-type" size={5} class="multi-select" name="type[]" multiple>{Object.values(AssetType).map((type) => <option class="form-option" value={assetTypeSlug(type)} selected={query.types.includes(type)}>{assetTypeTitle(type)}</option>)}</select>
    <label class="form-label" for="sort">Sort by</label><select id="sort" name="sort">{["popular", "latest", "oldest", "random"].map((sort) => <option class="form-option" value={sort} selected={query.sort === sort}>{sort[0]!.toUpperCase() + sort.slice(1)}</option>)}</select>
    <noscript><button type="submit">Search</button></noscript></form><Footer /><script src="/js/filters.js" defer></script></nav>;
}
export function AssetList({ assets, nextUrl, query, total, sourceCount, counts, updateCounts = false }: { assets: StoredAsset[]; nextUrl?: string; query: AssetQuery; total: number; sourceCount: number; counts: Counts; updateCounts?: boolean }) {
  const welcome = query.offset === 0 && !query.tags.length && !query.creators.length && !query.types.length && query.license === "any";
  return <>{welcome && <div id="welcome-message"><div><p>Welcome to <strong>3Dassets.one</strong>, a search engine for finding free, high-quality, human-made 3D resources. Currently listing <strong>{total} assets</strong> from <strong>{sourceCount} sources</strong>.</p>
    <p>This is a side project to <a class="subtle-link" href="https://ambientCG.com">ambientCG</a>, the free texture site. You can support the development via the <a class="subtle-link" href="https://patreon.com/ambientCG">ambientCG Patreon</a>. Suggest new sites via <a class="subtle-link" href="https://github.com/struffel/3d-assets-one/issues">GitHub</a>.</p></div></div>}
    {updateCounts && <CreatorSelect query={query} counts={counts} outOfBand />}
    {assets.map((asset) => { const creator = creatorById(asset.creatorId); return <div class="asset-box"><a target="_blank" rel="noopener noreferrer" href={`/go/${asset.id}`}>
      <img class="asset-creator-image only-hover" title={creator?.name} alt={creator?.name ?? "Creator"} width="32" height="32" src={`/static/creator/${asset.creatorId}.png`} />
      <span class="asset-name only-hover">{asset.title}</span><img class="asset-image" alt={asset.title} src={getThumbnailUrl(asset)} loading="lazy" /></a>
      <span class="asset-icons only-hover">{creator?.licenseUrl && <a href={creator.licenseUrl} title="License Details"><img src="/static/svg/scale-balance.svg" width="24" height="24" alt="License Details" /></a>}</span></div>; })}
    {nextUrl ? <><div style="width:1px;height:1px;opacity:0;transform:translateY(-650px);" id="load-more" hx-get={nextUrl} hx-trigger="intersect once" hx-swap="outerHTML"></div><noscript><a class="results-end-text" href={nextUrl}>Next page</a></noscript></>
      : <div id="end-reached" class="results-end-text">End of results.</div>}</>;
}

export function AboutCreators() {
  return <Layout page="about-creators"><Header /><main>{creators.map((c) => <div class="creator-box"><span><img class="creator-box-image" src={`/static/creator/${c.id}.png`} alt={c.name} /></span><span><h2>{c.name}</h2><p>{c.description}</p>
    {!c.supported && <p>Not yet indexed by this version of the site.</p>}<p><a class="subtle-link" href={c.url}>Main website</a>{c.licenseUrl && <> | <a class="subtle-link" href={c.licenseUrl}>License</a></>}</p></span></div>)}</main><Footer /></Layout>;
}
export function AboutSite() {
  return <Layout page="about-site"><Header /><main><h2>What is 3Dassets.one?</h2>
    <p>3Dassets.one is a search engine that combines the libraries of many independent CG asset websites like Poly Haven, ambientCG and others and allows you to look for the right texture, HDRI or model without having to open half a dozen browser tabs.</p>
    <p>The site automatically polls the websites of creators for new assets and lists them. You can filter the results by creator or using keywords, categories and licenses. When clicking on an asset you will be redirected to the creator's website. 3Dassets.one does not copy, archive or re-upload the assets.</p>
    <h2>Can I get my assets listed?</h2><p>Yes, you can submit your assets, but there are a few requirements:</p><ul>
      <li><strong>Your collection must already be available on the internet.</strong> You don't need to have your own website with a custom domain, a page on Gumroad, Sketchfab or other platforms works as well.</li>
      <li><strong>The assets must be available for free.</strong> There are no precise restrictions regarding the exact license, but 3Dassets.one currently does not list paid models.</li>
      <li><strong>Your collection should have at least ~20 assets.</strong></li><li><strong>Every asset must be addressable individually using a unique URL.</strong> The URL should ideally point to a dedicated page for just this asset: <pre>https://example.com/assets/bricks01</pre> But it can also use anchor tags: <pre>https://example.com/assets#bricks01</pre> This rule means that asset packs (which bundle multiple materials/models/HDRIs in one download) cannot be supported.</li></ul>
    <p>If your asset collection fulfills these criteria you can write to <strong>info [at] 3Dassets.one</strong> to discuss an integration.</p>
    <h2>API</h2><p>Below is a description for <code>v2</code> of the API for this version of 3Dassets.one. Please keep in mind that the API does not come with any uptime/availability guarantees. If you are using data from the API in another product a link back to the site is appreciated, along the lines of:</p>
    <blockquote>"Search results powered by <a href="https://3Dassets.one">3Dassets.one</a>."</blockquote>
    <h3><code>/api/v2/assets</code></h3><p>This endpoint allows searching the link database. Its HTTP parameters are identical to those of the main search page.</p>
    <p>Below is a table with all supported parameters. Values with the <code>[]</code>-suffix can be included multiple times in the query string to filter for multiple values.</p>
    <table><tbody><tr><td><code>q</code></td><td>The search string, a list of tags.</td></tr>
      <tr><td><code>creator[]</code></td><td>Allows searching for specific creators using their slug. Check the <code>/creators</code> endpoint to see a list of possible values.</td></tr>
      <tr><td><code>type[]</code></td><td>Allows searching for specific types using their slug. Check the <code>/types</code> endpoint to see a list of possible values.</td></tr>
      <tr><td><code>license</code></td><td>Filter for public domain or open licenses.</td></tr>
      <tr><td><code>offset</code></td><td>Allows shifting the results to allow pagination. Each page contains at most 48 assets.</td></tr>
      <tr><td><code>sort</code></td><td>Determines the sorting order of the result. Possible values are: <code>popular latest oldest random</code></td></tr></tbody></table>
    <h3><code>/api/v2/types</code></h3><p>This endpoint returns all asset types currently featured on 3Dassets.one. It does not accept any parameters.</p>
    <h3><code>/api/v2/creators</code></h3><p>This endpoint returns creator information. It does not accept any parameters.</p>
  </main><Footer /></Layout>;
}