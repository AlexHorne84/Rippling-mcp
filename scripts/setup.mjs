#!/usr/bin/env node
/**
 * Interactive setup for rippling-mcp.
 *
 * - Prompts for RIPPLING_API_TOKEN
 * - Optionally validates by hitting /departments
 * - Asks whether to restrict to a department / group allowlist
 * - Writes rippling-config.json
 * - Prints the exact claude_desktop_config.json snippet to paste
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { homedir, platform } from "node:os";

const rl = createInterface({ input, output });
const cwd = process.cwd();

async function ask(question, fallback = "") {
  const answer = (await rl.question(question)).trim();
  return answer.length === 0 ? fallback : answer;
}

async function askYesNo(question, defaultYes = false) {
  const hint = defaultYes ? "[Y/n]" : "[y/N]";
  const ans = (await rl.question(`${question} ${hint} `)).trim().toLowerCase();
  if (ans.length === 0) return defaultYes;
  return ans.startsWith("y");
}

function maskedToken(t) {
  if (!t) return "(none)";
  if (t.length <= 8) return "*".repeat(t.length);
  return `${t.slice(0, 4)}…${t.slice(-4)}`;
}

async function validateToken(token, baseUrl) {
  const url = `${baseUrl.replace(/\/+$/, "")}/departments?limit=1`;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function configSnippet(token, configPath) {
  const claudeConfigPath =
    platform() === "darwin"
      ? `${homedir()}/Library/Application Support/Claude/claude_desktop_config.json`
      : platform() === "win32"
        ? "%APPDATA%/Claude/claude_desktop_config.json"
        : `${homedir()}/.config/Claude/claude_desktop_config.json`;

  const distPath = resolve(cwd, "dist", "index.js");
  const snippet = {
    mcpServers: {
      rippling: {
        command: "node",
        args: [distPath],
        env: {
          RIPPLING_API_TOKEN: token,
          RIPPLING_CONFIG_PATH: configPath,
        },
      },
    },
  };
  return { claudeConfigPath, snippet };
}

async function main() {
  console.log("rippling-mcp setup\n=================\n");

  const existing = resolve(cwd, "rippling-config.json");
  if (existsSync(existing)) {
    const overwrite = await askYesNo(
      `rippling-config.json already exists at ${existing}. Overwrite?`,
      false
    );
    if (!overwrite) {
      console.log("Aborted. No changes made.");
      rl.close();
      return;
    }
  }

  let token = await ask("Rippling API token (input is shown; paste then press enter): ");
  while (!token) {
    token = await ask("Token cannot be empty. Paste your token: ");
  }

  const baseUrl =
    (await ask(
      "Base URL [https://api.rippling.com/platform/api] (or https://sandbox.rippling.com/api/platform/api): ",
      "https://api.rippling.com/platform/api"
    ));

  const verify = await askYesNo("Verify token against /departments now?", true);
  if (verify) {
    process.stdout.write("Verifying… ");
    const res = await validateToken(token, baseUrl);
    if (res.ok) {
      console.log("OK ✅");
    } else {
      console.log(
        `Failed${res.status ? ` (HTTP ${res.status})` : ""}${res.error ? `: ${res.error}` : ""}`
      );
      const proceed = await askYesNo("Continue anyway?", false);
      if (!proceed) {
        console.log("Aborted.");
        rl.close();
        return;
      }
    }
  }

  console.log("\nAccess scope:");
  console.log("  1) Full access — every department/group the token can see (default).");
  console.log("  2) Restrict to a department allowlist (recommended for portco sharing).");
  const choice = await ask("Choose [1/2] (default 1): ", "1");

  let allowedDepartmentIds = null;
  let allowedGroupIds = null;
  if (choice === "2") {
    const deps = await ask(
      "Comma-separated allowed department IDs (or blank to skip): "
    );
    if (deps) allowedDepartmentIds = deps.split(",").map((s) => s.trim()).filter(Boolean);

    const grps = await ask(
      "Comma-separated allowed group IDs (or blank to skip): "
    );
    if (grps) allowedGroupIds = grps.split(",").map((s) => s.trim()).filter(Boolean);
  }

  const configBody = {
    ...(allowedDepartmentIds ? { allowedDepartmentIds } : {}),
    ...(allowedGroupIds ? { allowedGroupIds } : {}),
  };
  writeFileSync(existing, JSON.stringify(configBody, null, 2) + "\n", "utf8");
  console.log(`\nWrote ${existing}`);

  const { claudeConfigPath, snippet } = configSnippet(token, existing);

  console.log("\n──────────────────────────────────────────────");
  console.log("Next: paste this into your Claude Desktop config.");
  console.log(`File: ${claudeConfigPath}`);
  console.log("──────────────────────────────────────────────\n");
  console.log(JSON.stringify(snippet, null, 2));
  console.log("\nIf you already have other MCP servers configured, merge the");
  console.log("`mcpServers.rippling` object into your existing `mcpServers` map.");
  console.log(`\nToken stored in Claude Desktop config (masked here): ${maskedToken(token)}`);
  console.log("After editing the config, fully quit + relaunch Claude Desktop.");

  rl.close();
}

main().catch((err) => {
  console.error("Setup failed:", err);
  rl.close();
  process.exit(1);
});
