import type { AssetType } from "../asset/asset-type.ts";

export type Candidate = { key: string; url: string; title: string; tags: string[]; type: AssetType; image: string };
export type IsIndexed = (key: string, url: string) => Promise<boolean>;
export type Adapter = (isIndexed?: IsIndexed) => AsyncGenerator<Candidate>;
export type JsonObject = Record<string, any>;

export async function fetchUrl(url: string, init: RequestInit = {}): Promise<Response> {
  if (new URL(url).protocol !== "https:") throw new Error(`Not an HTTPS URL: ${url}`);
  const headers = new Headers(init.headers);
  if (!headers.has("User-Agent")) headers.set("User-Agent", "3Dassets.one indexer (+https://3dassets.one)");
  const response = await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(30000), headers });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

export async function json(url: string, init?: RequestInit): Promise<any> {
  return (await fetchUrl(url, init)).json();
}