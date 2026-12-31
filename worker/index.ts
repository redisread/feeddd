/**
 * Optional Cloudflare Worker proxy for feeddd Web builds.
 * Native iOS / Android / macOS hosts fetch feeds directly; Web builds can point
 * `ReaderPrefs.webProxyUrl` at `/api/fetch` to bypass browser CORS safely.
 */

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 10_000;

export interface WorkerEnv {
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }

  // IPv6 literal checks only apply when the host contains ':'.
  if (host.includes(":")) {
    if (
      host === "::1" ||
      host === "::" ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("::ffff:")
    ) {
      return true;
    }
    return false;
  }

  // IPv4 literal checks (loopback, RFC1918, link-local, CGNAT, unspecified)
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

export function validateTargetUrl(raw: string): URL {
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http and https URLs are allowed");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Credentials in URL are not allowed");
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error("Target host is not allowed");
  }
  return parsed;
}

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "If-None-Match, If-Modified-Since, Accept",
    "Access-Control-Expose-Headers": "ETag, Last-Modified, Content-Type",
    "X-Content-Type-Options": "nosniff",
  };
}

async function fetchWithValidatedRedirects(
  startUrl: string,
  reqHeaders: Headers,
): Promise<Response> {
  let current = validateTargetUrl(startUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(current.href, {
        method: "GET",
        headers: reqHeaders,
        redirect: "manual",
        signal: controller.signal,
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location || hop === MAX_REDIRECTS) {
          throw new Error("Too many redirects");
        }
        current = validateTargetUrl(new URL(location, current).href);
        continue;
      }
      return res;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Too many redirects");
}

export default {
  async fetch(request: Request, env?: WorkerEnv): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    const url = new URL(request.url);
    if (url.pathname !== "/api/fetch") {
      if (env?.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return new Response("Not Found", { status: 404, headers: corsHeaders() });
    }
    if (request.method !== "GET") {
      return new Response("Method Not Allowed", { status: 405, headers: corsHeaders() });
    }

    const rawTarget = url.searchParams.get("url");
    if (!rawTarget) {
      return new Response(JSON.stringify({ error: "Missing url parameter" }), {
        status: 400,
        headers: { ...corsHeaders(), "Content-Type": "application/json" },
      });
    }

    try {
      const forwardHeaders = new Headers();
      forwardHeaders.set(
        "User-Agent",
        "feeddd-reader/0.1 (+https://github.com/redisread/feeddd)",
      );
      const accept = request.headers.get("accept");
      if (accept) forwardHeaders.set("Accept", accept);
      const ifNoneMatch = request.headers.get("if-none-match");
      if (ifNoneMatch) forwardHeaders.set("If-None-Match", ifNoneMatch);
      const ifModifiedSince = request.headers.get("if-modified-since");
      if (ifModifiedSince) forwardHeaders.set("If-Modified-Since", ifModifiedSince);

      const upstream = await fetchWithValidatedRedirects(rawTarget, forwardHeaders);
      const outHeaders = new Headers(corsHeaders());
      for (const name of ["content-type", "etag", "last-modified"]) {
        const value = upstream.headers.get(name);
        if (value) outHeaders.set(name, value);
      }

      if (upstream.status === 304) {
        return new Response(null, { status: 304, headers: outHeaders });
      }

      const contentLength = Number(upstream.headers.get("content-length") || "0");
      if (contentLength > MAX_RESPONSE_BYTES) {
        return new Response(JSON.stringify({ error: "Upstream response too large" }), {
          status: 502,
          headers: { ...corsHeaders(), "Content-Type": "application/json" },
        });
      }

      const body = await upstream.text();
      if (body.length > MAX_RESPONSE_BYTES) {
        return new Response(JSON.stringify({ error: "Upstream response too large" }), {
          status: 502,
          headers: { ...corsHeaders(), "Content-Type": "application/json" },
        });
      }

      return new Response(body, { status: upstream.status, headers: outHeaders });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Proxy fetch failed";
      const isValidation = /not allowed|Invalid URL|Credentials/i.test(message);
      return new Response(JSON.stringify({ error: message }), {
        status: isValidation ? 400 : 502,
        headers: { ...corsHeaders(), "Content-Type": "application/json" },
      });
    }
  },
};
