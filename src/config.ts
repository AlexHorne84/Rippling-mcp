import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

export interface RipplingConfig {
  apiToken: string;
  baseUrl: string;
  allowedDepartmentIds: string[] | null;
  allowedGroupIds: string[] | null;
  configPath: string | null;
}

const DEFAULT_BASE_URL = "https://rest.ripplingapis.com";

const ALLOWED_BASE_HOSTS = new Set([
  "rest.ripplingapis.com",
  "rest.ripplingpreviewapis.com",
]);

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

function validateBaseUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ConfigError(
      `RIPPLING_BASE_URL is not a valid URL: ${raw}`
    );
  }
  if (parsed.protocol !== "https:") {
    throw new ConfigError(
      `RIPPLING_BASE_URL must use https:// (got ${parsed.protocol})`
    );
  }
  if (!ALLOWED_BASE_HOSTS.has(parsed.hostname)) {
    throw new ConfigError(
      `RIPPLING_BASE_URL host must be one of ${[...ALLOWED_BASE_HOSTS].join(", ")} (got ${parsed.hostname})`
    );
  }
  return raw.replace(/\/+$/, "");
}

function readConfigFile(path: string): {
  allowedDepartmentIds: string[] | null;
  allowedGroupIds: string[] | null;
} {
  const raw = readFileSync(path, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new ConfigError(`Failed to parse ${path}: ${(err as Error).message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ConfigError(`${path} must be a JSON object`);
  }
  const obj = parsed as Record<string, unknown>;

  const normalizeList = (key: string): string[] | null => {
    const v = obj[key];
    if (v === undefined || v === null) return null;
    if (!Array.isArray(v)) {
      throw new ConfigError(`${path}: ${key} must be an array of strings`);
    }
    if (v.length === 0) return null;
    return v.map((x, i) => {
      if (typeof x !== "string" || x.length === 0) {
        throw new ConfigError(`${path}: ${key}[${i}] must be a non-empty string`);
      }
      return x;
    });
  };

  return {
    allowedDepartmentIds: normalizeList("allowedDepartmentIds"),
    allowedGroupIds: normalizeList("allowedGroupIds"),
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): RipplingConfig {
  const apiToken = env.RIPPLING_API_TOKEN;
  if (!apiToken || apiToken.trim().length === 0) {
    throw new ConfigError(
      "RIPPLING_API_TOKEN is required. Get one at Rippling > Settings > API Tokens and pass it via env."
    );
  }

  const baseUrl = validateBaseUrl(env.RIPPLING_BASE_URL || DEFAULT_BASE_URL);

  const explicitPath = env.RIPPLING_CONFIG_PATH;
  const candidatePaths = [
    explicitPath,
    resolve(process.cwd(), "rippling-config.json"),
  ].filter((p): p is string => !!p);

  let allowedDepartmentIds: string[] | null = null;
  let allowedGroupIds: string[] | null = null;
  let configPath: string | null = null;

  for (const p of candidatePaths) {
    if (existsSync(p)) {
      const parsed = readConfigFile(p);
      allowedDepartmentIds = parsed.allowedDepartmentIds;
      allowedGroupIds = parsed.allowedGroupIds;
      configPath = p;
      break;
    }
  }

  if (explicitPath && configPath !== explicitPath) {
    throw new ConfigError(
      `RIPPLING_CONFIG_PATH was set to ${explicitPath} but no file exists there.`
    );
  }

  return {
    apiToken,
    baseUrl,
    allowedDepartmentIds,
    allowedGroupIds,
    configPath,
  };
}
