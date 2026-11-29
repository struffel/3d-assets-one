# 3Dassets.one — Bun implementation

This is a separate implementation of the site in the repository root. It does not modify the PHP site or use its SQLite database. Hono renders HTML; HTMX updates the catalog filters, with ordinary GET forms and pagination as a fallback. The web server and scheduled scraper share a libSQL server. The scraper uploads images over FTP; the browser reads them from a CDN URL.

## Development

From this directory, with Docker and Docker Compose installed:

```sh
docker compose up --build -d
docker compose logs -f scraper
```

Open <http://localhost:7000>. The local CDN is at <http://localhost:7001>. Port 7000 must not already be in use by the original PHP stack. The scraper starts automatically, indexing up to 25 new assets per creator each hour. It may take a little while for results to appear. Database data is in the `libsql-data` Docker volume; uploaded thumbnails are in the gitignored `data/thumbnails/` directory, shared by FTP and NGINX.

For a small ambientCG-only test run:

```sh
docker compose run --rm -e SCRAPE_LIMIT=5 scraper bun run src/scraper.ts ambientcg --once
```

Running this alongside the scheduled scraper is safe for database inserts, but stopping the scheduled scraper first avoids redundant downloads. Repeat runs skip indexed URLs; failures are retried on subsequent runs. `docker compose logs scraper` shows failures per source. To stop the stack use `docker compose down`. Adding `-v` also **deletes the database volume**; it does not delete the thumbnail directory.

The official image is `ghcr.io/tursodatabase/libsql-server:latest` (the unqualified Docker Hub image `tursodatabase/libsql-server:latest` is not public). Services restart if the database is not yet ready at startup.

## Configuration

Copy `.env.example` to `.env` in this directory to override Compose settings. The defaults are for local development only.

| Setting | Default | Description |
| --- | --- | --- |
| `SCRAPE_CREATOR` | `all` | `all`, `ambientcg`, `polyhaven`, `3d-textures`, `sharetextures`, or `texturecan` |
| `SCRAPE_LIMIT` | `25` | Maximum new assets per source and run, capped at 500 |
| `SCRAPE_INTERVAL_SECONDS` | `3600` | Delay between runs, minimum 60 seconds |
| `DB_URL` | `http://db:8080` | libSQL URL for both Bun services |
| `DB_AUTH_TOKEN` | empty | Optional libSQL authentication token |
| `FTP_HOST`, `FTP_PORT` | `ftp`, `21` | FTP server used by the scraper |
| `FTP_USER`, `FTP_PASSWORD` | `thumbnails`, `development` | FTP account; change for deployment |
| `FTP_SECURE` | `false` | Set to `true` for explicit FTPS |
| `CDN_URL` | `http://localhost:7001` | Public, browser-accessible CDN root, without a trailing slash |

The FTP account must be able to create directories and upload files in the CDN's origin directory. `CDN_URL` must refer to the same storage, and should use HTTPS in production. The supplied FTP, NGINX and unauthenticated libSQL containers are **development services**, not a hardened public deployment. Do not expose them directly to the internet; use authenticated libSQL, FTPS, secure credentials, appropriate CDN caching, and an HTTPS reverse proxy for production. For local FTP, only the scraper has network access; no FTP ports are published on the host. The Bun image supports external `DB_URL`, `DB_AUTH_TOKEN`, FTP and CDN settings without local storage containers.

## Running and testing without Compose

Install Bun and run `bun install`, `bun run check`, and `bun test`. The tests use an isolated in-memory database and do not contact external websites. The app defaults to `file:./data/3d1.db` if `DB_URL` is unset; run `bun run start` to start it. The scraper requires a reachable FTP server even when using a local database. Use `bun run src/scraper.ts ambientcg --once` for a single pass or omit `--once` for the scheduled loop. The app and scraper initialize their own schema on startup; `bun run migrate` can also initialize it explicitly.

Application code is in `src/`, tests in `tests/`, and all browser assets, including the CSS, creator icons, favicons, and Red Hat fonts, are in `public/`. The fonts are distributed under the SIL Open Font License; their licenses are included alongside them. Docker Compose builds using this directory as its complete build context. The project can be built and run independently of the PHP site and its files.

## Scope and behavior

The TypeScript index currently supports ambientCG, Poly Haven, 3D Textures, Share Textures, and Texture Can. The original creator list remains visible, but unsupported sources are not scraped yet and are marked on the creators page. Other PHP source adapters, the PHP admin/validation tools, RSS, and import of the existing PHP database are not yet ported. An upstream site changing its API or blocking requests can cause a source to fail without stopping other sources. The scraper adds new assets; it does not yet update or remove previously indexed assets. Thumbnail upload precedes the database transaction, so an interrupted insert can leave an unused file, but cannot create an asset with an upload that failed. Search uses normalized whole-word tags, all of which must match. Sorting by popularity uses clicks adjusted for asset age.

Public endpoints include `/`, `/go/:id`, `/about-site`, `/about-creators`, `/api/v2/assets`, `/api/v2/creators`, `/api/v2/types`, and `/health`. The TypeScript API is independent of the PHP API and does not promise identical response formats. Asset downloads and licenses remain the responsibility of the original creators; always check the linked license before use.