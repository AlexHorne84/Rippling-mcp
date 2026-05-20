import { describe, it, expect } from "vitest";
import { RipplingApiError, sanitizeErrorBody } from "../src/errors.js";

describe("sanitizeErrorBody", () => {
  it("redacts secret-looking keys in JSON bodies", () => {
    const body = JSON.stringify({
      error: "bad",
      authorization: "Bearer abc123",
      apiToken: "secret",
      nested: { secretKey: "x", ok: 1 },
    });
    const out = sanitizeErrorBody(body)!;
    expect(out).not.toContain("abc123");
    expect(out).not.toContain('"secret"');
    expect(out).toContain("[redacted]");
    expect(out).toContain('"ok":1');
  });

  it("redacts bearer/token patterns in non-JSON text", () => {
    const out = sanitizeErrorBody("Authorization: Bearer abcdef")!;
    expect(out).toContain("[redacted]");
  });

  it("passes through undefined", () => {
    expect(sanitizeErrorBody(undefined)).toBeUndefined();
  });
});

describe("RipplingApiError.toToolResult", () => {
  it("includes endpoint, status, and a hint", () => {
    const err = new RipplingApiError("boom", 401, "/employees", "denied");
    const r = err.toToolResult();
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toContain("/employees");
    expect(r.content[0].text).toContain("401");
    expect(r.content[0].text).toMatch(/Hint:/);
  });

  it("never echoes secrets from detail body", () => {
    const err = new RipplingApiError("boom", 500, "/x", JSON.stringify({ token: "leak" }));
    const r = err.toToolResult();
    expect(r.content[0].text).not.toContain("leak");
  });
});
