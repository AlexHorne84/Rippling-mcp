import { appendFileSync, mkdirSync, renameSync, statSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const MAX_BYTES = 10 * 1024 * 1024;

const STATE_DIR =
  process.env.RIPPLING_MCP_STATE_DIR ||
  join(homedir(), ".local", "state", "rippling-mcp");

const LOG_PATH = join(STATE_DIR, "log.jsonl");

export type AuditResult = "ok" | "denied" | "error";

export interface AuditEntry {
  tool: string;
  result: AuditResult;
  latencyMs: number;
  argSummary?: Record<string, string | number | boolean>;
  reason?: string;
}

let inited = false;
function ensureDir(): void {
  if (inited) return;
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    inited = true;
  } catch {
    // best-effort; logging never throws
  }
}

function rotateIfNeeded(): void {
  try {
    if (!existsSync(LOG_PATH)) return;
    const { size } = statSync(LOG_PATH);
    if (size >= MAX_BYTES) {
      renameSync(LOG_PATH, `${LOG_PATH}.1`);
    }
  } catch {
    // best-effort
  }
}

export function audit(entry: AuditEntry): void {
  ensureDir();
  rotateIfNeeded();
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    ...entry,
  });
  try {
    appendFileSync(LOG_PATH, line + "\n", { encoding: "utf8" });
  } catch {
    // never throw from the audit path
  }
}

export function getLogPath(): string {
  return LOG_PATH;
}
