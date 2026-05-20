import { describe, it, expect, vi, afterEach } from "vitest";
import { RipplingClient } from "../src/client.js";
import { RipplingApiError } from "../src/errors.js";
import type { RipplingConfig } from "../src/config.js";

const cfg: RipplingConfig = {
  apiToken: "tok-xyz",
  baseUrl: "https://rest.ripplingapis.com",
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

function mockFetchSequence(
  responses: Array<Partial<Response> & { jsonBody?: unknown; textBody?: string }>
) {
  const headers = new Headers();
  let i = 0;
  return vi.fn(async () => {
    const r = responses[i++] ?? responses[responses.length - 1];
    return {
      ok: r.ok ?? true,
      status: r.status ?? 200,
      headers,
      json: async () => r.jsonBody ?? {},
      text: async () => r.textBody ?? "",
    } as unknown as Response;
  });
}

describe("RipplingClient", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("sends bearer auth + accept headers", async () => {
    const f = mockFetch({ jsonBody: { results: [] } });
    globalThis.fetch = f as unknown as typeof fetch;
    const client = new RipplingClient(cfg);
    const result = await client.call("/companies/");
    expect(result).toEqual({ results: [] });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://rest.ripplingapis.com/companies/");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok-xyz");
  });

  it("builds query params", async () => {
    const f = mockFetch({ jsonBody: {} });
    globalThis.fetch = f as unknown as typeof fetch;
    const client = new RipplingClient(cfg);
    await client.call("/workers/", {
      query: { cursor: "abc", filter: "status='ACTIVE'", skip: undefined },
    });
    const [url] = f.mock.calls[0] as [string];
    expect(url).toContain("cursor=abc");
    expect(url).toContain("filter=status%3D%27ACTIVE%27");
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

  it("listAll follows next_link until empty", async () => {
    const f = mockFetchSequence([
      {
        jsonBody: {
          results: [{ id: "1" }, { id: "2" }],
          next_link: "https://rest.ripplingapis.com/workers/?cursor=p2",
        },
      },
      {
        jsonBody: {
          results: [{ id: "3" }],
        },
      },
    ]);
    globalThis.fetch = f as unknown as typeof fetch;
    const client = new RipplingClient(cfg);
    const all = await client.listAll("/workers/");
    expect(all).toEqual([{ id: "1" }, { id: "2" }, { id: "3" }]);
    expect(f.mock.calls.length).toBe(2);
    expect((f.mock.calls[1] as [string])[0]).toContain("cursor=p2");
  });
});
