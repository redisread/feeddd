import type { HttpFetcher, HttpFetchResponse, KeyValueStorage } from "./contracts.ts";

export function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    async getItem(key: string) {
      return map.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      map.set(key, value);
    },
    async removeItem(key: string) {
      map.delete(key);
    },
  };
}

export interface CreateHttpFetcherOptions {
  /** Optional proxy base URL (e.g. "https://feeddd.example.com/api/fetch") used on Web to avoid CORS. */
  proxyUrl?: string;
  fetchImpl?: typeof fetch;
}

function headersToRecord(headers: Headers): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((value, key) => {
    record[key.toLowerCase()] = value;
  });
  return record;
}

export function createHttpFetcher(options: CreateHttpFetcherOptions = {}): HttpFetcher {
  const impl = options.fetchImpl ?? fetch;
  return {
    async get(url: string, headers: Record<string, string> = {}): Promise<HttpFetchResponse> {
      const target = options.proxyUrl
        ? `${options.proxyUrl}${options.proxyUrl.includes("?") ? "&" : "?"}url=${encodeURIComponent(url)}`
        : url;
      const response = await impl(target, {
        method: "GET",
        headers,
      });
      const body = response.status === 304 ? "" : await response.text();
      return {
        status: response.status,
        url: response.url || url,
        headers: headersToRecord(response.headers),
        body,
      };
    },
  };
}
