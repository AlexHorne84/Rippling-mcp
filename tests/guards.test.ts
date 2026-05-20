import { describe, it, expect } from "vitest";
import {
  assertDepartmentAllowed,
  assertGroupAllowed,
  filterByDepartment,
  requireConfirm,
  withUntrustedNote,
} from "../src/guards.js";
import {
  AllowlistDeniedError,
  ConfirmRequiredError,
} from "../src/errors.js";
import type { RipplingConfig } from "../src/config.js";

const base: RipplingConfig = {
  apiToken: "x",
  baseUrl: "https://api.rippling.com/platform/api",
  allowedDepartmentIds: null,
  allowedGroupIds: null,
  configPath: null,
};

describe("requireConfirm", () => {
  it("rejects missing confirm", () => {
    expect(() => requireConfirm("t", undefined)).toThrow(ConfirmRequiredError);
    expect(() => requireConfirm("t", false)).toThrow(ConfirmRequiredError);
  });
  it("accepts confirm: true", () => {
    expect(() => requireConfirm("t", true)).not.toThrow();
  });
});

describe("department allowlist", () => {
  it("allows everything when null", () => {
    expect(() => assertDepartmentAllowed(base, "anything")).not.toThrow();
  });
  it("rejects ids outside allowlist", () => {
    const cfg = { ...base, allowedDepartmentIds: ["a", "b"] };
    expect(() => assertDepartmentAllowed(cfg, "c")).toThrow(AllowlistDeniedError);
    expect(() => assertDepartmentAllowed(cfg, "a")).not.toThrow();
  });
});

describe("group allowlist", () => {
  it("rejects ids outside allowlist", () => {
    const cfg = { ...base, allowedGroupIds: ["g1"] };
    expect(() => assertGroupAllowed(cfg, "g2")).toThrow(AllowlistDeniedError);
    expect(() => assertGroupAllowed(cfg, "g1")).not.toThrow();
  });
});

describe("filterByDepartment", () => {
  it("returns full list when no allowlist", () => {
    const rows = [{ department: "a" }, { department: "b" }];
    expect(filterByDepartment(base, rows, (r) => r.department as string)).toHaveLength(2);
  });
  it("filters by allowlist", () => {
    const cfg = { ...base, allowedDepartmentIds: ["a"] };
    const rows = [{ department: "a" }, { department: "b" }, {}];
    expect(filterByDepartment(cfg, rows, (r) => r.department as string)).toEqual([
      { department: "a" },
    ]);
  });
});

describe("withUntrustedNote", () => {
  it("wraps payload with prompt-injection guard text", () => {
    const r = withUntrustedNote({ hello: "world" });
    expect(r.content[0].text).toMatch(/untrusted user content/);
    expect(r.content[0].text).toMatch(/"hello": "world"/);
  });
  it("handles undefined", () => {
    const r = withUntrustedNote(undefined);
    expect(r.content[0].text).toMatch(/no content/);
  });
});
