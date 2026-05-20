import { describe, it, expect, beforeEach } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, ConfigError } from "../src/config.js";

describe("loadConfig", () => {
  let tmp: string;
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "rippling-config-"));
  });

  it("throws when token missing", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
  });

  it("accepts default base URL", () => {
    const cfg = loadConfig({ RIPPLING_API_TOKEN: "x" });
    expect(cfg.baseUrl).toBe("https://api.rippling.com/platform/api");
    expect(cfg.allowedDepartmentIds).toBeNull();
  });

  it("accepts sandbox base URL", () => {
    const cfg = loadConfig({
      RIPPLING_API_TOKEN: "x",
      RIPPLING_BASE_URL: "https://sandbox.rippling.com/api/platform/api",
    });
    expect(cfg.baseUrl).toBe("https://sandbox.rippling.com/api/platform/api");
  });

  it("rejects non-rippling base URL (SSRF guard)", () => {
    expect(() =>
      loadConfig({
        RIPPLING_API_TOKEN: "x",
        RIPPLING_BASE_URL: "https://evil.example.com/api",
      })
    ).toThrow(/host must be one of/);
  });

  it("rejects non-https base URL", () => {
    expect(() =>
      loadConfig({
        RIPPLING_API_TOKEN: "x",
        RIPPLING_BASE_URL: "http://api.rippling.com/platform/api",
      })
    ).toThrow(/must use https/);
  });

  it("loads allowlist from config file", () => {
    const p = join(tmp, "rippling-config.json");
    writeFileSync(
      p,
      JSON.stringify({
        allowedDepartmentIds: ["dept-1", "dept-2"],
        allowedGroupIds: ["grp-a"],
      })
    );
    const cfg = loadConfig({ RIPPLING_API_TOKEN: "x", RIPPLING_CONFIG_PATH: p });
    expect(cfg.allowedDepartmentIds).toEqual(["dept-1", "dept-2"]);
    expect(cfg.allowedGroupIds).toEqual(["grp-a"]);
    rmSync(tmp, { recursive: true });
  });

  it("treats empty allowlist as full access", () => {
    const p = join(tmp, "rippling-config.json");
    writeFileSync(p, JSON.stringify({ allowedDepartmentIds: [] }));
    const cfg = loadConfig({ RIPPLING_API_TOKEN: "x", RIPPLING_CONFIG_PATH: p });
    expect(cfg.allowedDepartmentIds).toBeNull();
    rmSync(tmp, { recursive: true });
  });

  it("rejects bad allowlist file shape", () => {
    const p = join(tmp, "rippling-config.json");
    writeFileSync(p, JSON.stringify({ allowedDepartmentIds: [123] }));
    expect(() =>
      loadConfig({ RIPPLING_API_TOKEN: "x", RIPPLING_CONFIG_PATH: p })
    ).toThrow(ConfigError);
    rmSync(tmp, { recursive: true });
  });

  it("throws when RIPPLING_CONFIG_PATH points to missing file", () => {
    expect(() =>
      loadConfig({
        RIPPLING_API_TOKEN: "x",
        RIPPLING_CONFIG_PATH: join(tmp, "nope.json"),
      })
    ).toThrow(/no file exists/);
  });
});
