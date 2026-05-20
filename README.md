# rippling-mcp

Personal MCP server for [Rippling](https://www.rippling.com/) HRIS, built for
Primary VC and portfolio company use.

- **API key permissions are the boundary.** Whatever your Rippling API token can
  do, the MCP can do. Read-only token → read-only tools. Read+write token →
  read+write. Issue your token with the scopes you actually want.
- **Allowlist optional.** By default the MCP exposes everything the token can
  see. Optionally restrict to specific department IDs (or group IDs) for an
  extra in-code safety layer. Enforcement runs through a single
  `withAllowlist` seam.
- **Destructive ops require confirm.** `process_leave_request`, `create_group`,
  `update_group`, and `delete_group` require an explicit `confirm: true`
  argument before executing.
- **Universal passthrough.** `rippling_call(method, endpoint, body)` lets you
  reach any endpoint not wrapped explicitly. The API token still gates
  everything.
- **Local-only.** Runs on your Mac via Claude Desktop's stdio transport.
  Nothing is shared between teammates; everyone runs their own copy with their
  own token.
- **Structured audit log.** One JSONL line per tool call. No tokens, no
  response bodies, no PII.
- **SSRF-guarded base URL.** `RIPPLING_BASE_URL` is restricted to
  `api.rippling.com` and `sandbox.rippling.com` over HTTPS.
- **Prompt-injection guard.** Every tool result is wrapped with a `_note`
  preamble reminding the LLM that Rippling free-text fields are untrusted user
  content.

---

## 🚀 Quick start for teammates / portcos

**You need:** macOS, ~20 minutes, Rippling admin access (or someone who can
create an API token for you).

### 1. Install Claude Desktop and Claude Code

- Claude Desktop: https://claude.ai/download
- Claude Code: open Terminal and run `npm install -g @anthropic-ai/claude-code`
  (if `npm` isn't installed yet, don't worry — the tutorial handles that)

### 2. Clone this repo

Open Terminal and run:

```bash
cd ~ && git clone https://github.com/AlexHorne84/rippling-mcp.git && cd rippling-mcp
```

### 3. Start Claude Code in this folder

```bash
claude
```

### 4. Paste this prompt into Claude Code

```
Please read TUTORIAL.md in this folder and walk me through the setup step by
step. I'm new to this — go slow, wait for me to confirm between steps, and
help me diagnose any errors that come up. Start with Step 0.
```

That's it. Claude Code will walk you through prerequisites, install missing
pieces, run the interactive setup, and wire everything into Claude Desktop.

**Troubleshooting or questions?** Ping Alex.

---

## Tools (what you can ask Claude once set up)

**Company**
| Tool | Description |
|---|---|
| `get_company` | Company details (name, EIN, address). |
| `list_departments` | Departments, filtered by allowlist if configured. |
| `list_work_locations` | Work locations and addresses. |

**Employees** (department-allowlist filtered)
| Tool | Description |
|---|---|
| `list_employees(limit?, offset?)` | Active employees, filtered to allowed departments. |
| `get_employee(employeeId)` | One employee by role ID; returns `_filtered: true` placeholder if outside the allowlist. |
| `list_all_employees(limit?, offset?, ein?)` | Includes terminated; same allowlist filter. |
| `search_employees(query, limit?)` | Client-side search over name/email/title/department. |

**Organization**
| Tool | Description |
|---|---|
| `list_teams` | Teams and subteam relationships. |
| `list_levels(limit?, offset?)` | Position levels (IC, Manager, Executive). |
| `list_custom_fields(limit?, offset?)` | Custom field definitions. |

**Leave**
| Tool | Description |
|---|---|
| `get_leave_balances(roleId)` | PTO / sick / other balances for an employee. |
| `list_leave_requests(status?, startDate?, endDate?, requestedBy?, limit?, offset?)` | Leave requests with filters. |
| `list_leave_types` | Leave types configured for the company. |
| `process_leave_request(requestId, action, confirm)` | **DESTRUCTIVE.** Approve/decline. Requires `confirm: true`. |

**Groups** (group-allowlist gated on writes)
| Tool | Description |
|---|---|
| `list_groups` | Groups, filtered by allowlist if configured. |
| `create_group(name, spokeId, userIds, confirm)` | **DESTRUCTIVE.** Requires `confirm: true`. |
| `update_group(groupId, name?, userIds?, confirm)` | **DESTRUCTIVE.** Allowlist-gated. Requires `confirm: true`. |
| `delete_group(groupId, confirm)` | **DESTRUCTIVE.** Allowlist-gated. Requires `confirm: true`. |

**Activity**
| Tool | Description |
|---|---|
| `get_company_activity(startDate?, endDate?, limit?)` | Hires, role changes, terminations. |

**Universal passthrough**
| Tool | Description |
|---|---|
| `rippling_call(method, endpoint, body?, query?)` | Any Rippling endpoint not wrapped above. Allowlist NOT enforced; the API token's scopes are the only gate. |

---

## Example prompts (once set up)

> *"Who's on leave next week?"* → `list_leave_requests` with date filters
> *"What's Alice's PTO balance?"* → `search_employees` then `get_leave_balances`
> *"Show the engineering org chart"* → `list_departments` + `list_employees`
> *"Approve leave request `<uuid>`."* → `process_leave_request` (Claude will prompt for confirm)

---

## Manual install (without the tutorial)

If you already know what you're doing:

```bash
git clone https://github.com/AlexHorne84/rippling-mcp.git
cd rippling-mcp
npm install
npm run build
npm run setup            # interactive: prompts for token, optional allowlist
# then follow the printed Claude Desktop config snippet
```

### Rippling API token scope checklist

The token's scopes are the only enforcement boundary on what the MCP can do.
Pick the scope set that matches your intended use.

**Read-only (recommended starting point):**
- Company Read
- Employees Read
- Departments / Work Locations Read
- Leave Read

**Read + safe writes** (approve leave, edit groups):
- Above, plus Leave Write, Groups Write

Do not enable scopes you don't intend to use.

### Scope: full access vs department allowlist

By default the MCP exposes every department the token can see — `npm run setup`
will ask once, default is full access. Choose restricted mode if you want an
extra in-code allowlist layer (e.g. portco shares a broader token but wants
the MCP only to surface specific departments).

Get department IDs from `list_departments` once the token works.

---

## Switching scope or editing the allowlist

Edit `rippling-config.json` directly:

```json
{
  "allowedDepartmentIds": ["dept-uuid-1", "dept-uuid-2"],
  "allowedGroupIds": ["group-uuid-1"]
}
```

To switch to full access, remove the relevant field (or set to `[]`). Save and
fully restart Claude Desktop. No rebuild needed — config is read on each
server start.

## Updating the code

```bash
cd rippling-mcp
git pull
npm install
npm run build
```

Then restart Claude Desktop.

---

## Development

```bash
npm test            # vitest
npm run typecheck   # tsc --noEmit
npm run build       # compile to dist/
```

## Audit log

Every tool call writes one JSONL line to
`~/.local/state/rippling-mcp/log.jsonl`. Rotates at 10MB →
`log.jsonl.1`. No API tokens, no response bodies, no PII beyond opaque IDs.

```jsonl
{"ts":"2026-05-20T18:22:11.000Z","tool":"list_employees","result":"ok","latencyMs":412,"argSummary":{"limit":50}}
{"ts":"2026-05-20T18:22:34.000Z","tool":"process_leave_request","result":"denied","latencyMs":2,"argSummary":{"requestId":"abc","action":"APPROVE"},"reason":"confirm"}
```

## Security posture

- API token lives in env vars. Never written to logs or error messages.
- Error bodies passed back to the LLM are scrubbed for any field whose key
  matches `/auth|token|key|secret|cookie|bearer/i`.
- `RIPPLING_BASE_URL` rejects any host outside the Rippling SaaS allowlist
  (SSRF mitigation).
- Every ID input is constrained by Zod to `^[A-Za-z0-9_\-:.]+$` before being
  passed to `encodeURIComponent`.
- Allowlist-denial errors echo the requested ID for self-correction, never the
  allowed list itself.
- Tool output is wrapped in a `_note` preamble warning the LLM that free-text
  Rippling fields are untrusted user content (prompt-injection mitigation).

## What this intentionally does NOT do

- No PII in audit logs — only IDs and counts.
- No allowlist enforcement on `rippling_call` — by design. Use the wrapped
  tools when you want the allowlist applied.
- No persistent state beyond the audit log and `rippling-config.json`.
- No analytics, no telemetry.
