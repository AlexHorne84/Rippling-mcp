import { RipplingApiError } from "./errors.js";
import type { RipplingConfig } from "./config.js";

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
}

export interface RipplingListResponse<T = unknown> {
  results: T[];
  next_link?: string;
  __meta?: unknown;
}

interface RateLimitState {
  remaining: number | null;
  resetEpochMs: number | null;
}

const ALLOWED_PASSTHROUGH_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
]);

export class RipplingClient {
  private readonly rate: RateLimitState = { remaining: null, resetEpochMs: null };

  constructor(private readonly config: RipplingConfig) {}

  private buildUrl(endpoint: string, query?: RequestOptions["query"]): string {
    const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const url = new URL(this.config.baseUrl + normalized);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined) continue;
        url.searchParams.set(k, String(v));
      }
    }
    return url.toString();
  }

  private async waitForRateLimit(): Promise<void> {
    if (this.rate.remaining !== null && this.rate.remaining <= 1 && this.rate.resetEpochMs) {
      const waitMs = this.rate.resetEpochMs - Date.now();
      if (waitMs > 0 && waitMs < 15_000) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
  }

  private trackRateLimit(headers: Headers): void {
    const rem = headers.get("x-ratelimit-remaining");
    const reset = headers.get("x-ratelimit-reset");
    if (rem !== null) {
      const n = Number(rem);
      if (Number.isFinite(n)) this.rate.remaining = n;
    }
    if (reset !== null) {
      const n = Number(reset);
      if (Number.isFinite(n)) this.rate.resetEpochMs = n * 1000;
    }
  }

  async call<T = unknown>(endpoint: string, opts: RequestOptions = {}): Promise<T> {
    await this.waitForRateLimit();
    const method = opts.method ?? "GET";
    const url = this.buildUrl(endpoint, opts.query);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.config.apiToken}`,
      Accept: "application/json",
    };
    let body: string | undefined;
    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }

    const response = await fetch(url, { method, headers, body });
    this.trackRateLimit(response.headers);

    if (!response.ok) {
      let detail: string | undefined;
      try {
        detail = await response.text();
      } catch {
        // ignore
      }
      throw new RipplingApiError(
        `Rippling API ${method} ${endpoint} returned ${response.status}`,
        response.status,
        endpoint,
        detail
      );
    }

    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  /** Fetch a single page of a Tier 1 list endpoint. */
  async list<T = Record<string, unknown>>(
    endpoint: string,
    params: {
      cursor?: string;
      filter?: string;
      expand?: string;
      order_by?: string;
    } = {}
  ): Promise<RipplingListResponse<T>> {
    return this.call<RipplingListResponse<T>>(endpoint, { query: params });
  }

  /** Paginate through every page of a list endpoint, returning the merged results. */
  async listAll<T = Record<string, unknown>>(
    endpoint: string,
    params: { filter?: string; expand?: string; order_by?: string } = {},
    maxPages = 100
  ): Promise<T[]> {
    const out: T[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < maxPages; i++) {
      const page = await this.list<T>(endpoint, { ...params, cursor });
      if (Array.isArray(page.results)) out.push(...page.results);
      const next = page.next_link;
      if (!next) break;
      const parsedCursor = extractCursor(next);
      if (!parsedCursor) break;
      cursor = parsedCursor;
    }
    return out;
  }

  async passthrough(
    method: string,
    endpoint: string,
    body?: unknown,
    query?: Record<string, string | number | boolean | undefined>
  ): Promise<unknown> {
    const upper = method.toUpperCase();
    if (!ALLOWED_PASSTHROUGH_METHODS.has(upper)) {
      throw new Error(`Unsupported HTTP method: ${method}`);
    }
    return this.call(endpoint, {
      method: upper as RequestOptions["method"],
      body,
      query,
    });
  }
}

function extractCursor(nextLink: string): string | undefined {
  try {
    const u = new URL(nextLink);
    return u.searchParams.get("cursor") ?? undefined;
  } catch {
    return undefined;
  }
}
