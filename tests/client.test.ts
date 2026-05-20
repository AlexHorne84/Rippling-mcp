import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { RipplingClient } from "../src/client.js";
import { RipplingApiError } from "../src/errors.js";
import type { RipplingConfig } from "../src/config.js";

const cfg: RipplingConfig = {
  apiToken: "tok-xyz",
  baseUrl: "https://api.rippling.com/platform/api",
  allowedDepartmentIds: null,
  allowedGroupIds: null,
  configPath: null,
};

function mockFetch(response: Partial<Response> & { jsonBody?: unknown; textBody?: string }) {
  const headers = new Headers();
  return vi.fn(async () =>
    ({
      ok: response.ok ?? true,
      status: response.status ?? 200,
      headers,
      json: async () => response.jsonBody ?? {},
      text: async () => response.textBody ?? "",
    }) as unknown as Response
  );
}

describe("RipplingClient", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    // each test reassigns
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("sends bearer auth + accept headers", async () => {
    const f = mockFetch({ jsonBody: { ok: true } });
    globalThis.fetch = f as unknown as typeof fetch;
    const client = new RipplingClient(cfg);
    const result = await client.call("/companies/current");
    expect(result).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.rippling.com/platform/api/companies/current");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok-xyz");
  });

  it("builds query params", async () => {
    const f = mockFetch({ jsonBody: [] });
    globalThis.fetch = f as unknown as typeof fetch;
    const client = new RipplingClient(cfg);
    await client.call("/employees", { query: { limit: 10, offset: 20, skip: undefined } });
    const [url] = f.mock.calls[0] as [string];
    expect(url).toContain("limit=10");
    expect(url).toContain("offset=20");
    expect(url).not.toContain("skip=");
  });

  it("throws RipplingApiError on non-OK", async () => {
    const f = mockFetch({ ok: false, status: 401, textBody: "denied" });
    globalThis.fetch = f as unknown as typeof fetch;
    const client = new RipplingClient(cfg);
    await expect(client.call("/x")).rejects.toBeInstanceOf(RipplingApiError);
  });

  it("returns undefined on 204", async () => {
    const f = mockFetch({ ok: true, status: 204 });
    globalThis.fetch = f as unknown as typeof fetch;
    const client = new RipplingClient(cfg);
    const result = await client.call("/x", { method: "DELETE" });
    expect(result).toBeUndefined();
  });

  it("passthrough rejects unsupported methods", async () => {
    const client = new RipplingClient(cfg);
    await expect(client.passthrough("CONNECT", "/x")).rejects.toThrow(/Unsupported/);
  });
});
