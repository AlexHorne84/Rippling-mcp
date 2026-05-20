# rippling-mcp

Personal MCP server for the [Rippling Platform API](https://developer.rippling.com/)
(Tier 1, read-oriented HRIS data plane), built for Primary VC and portfolio
company use.

- **API token permissions are the boundary.** Whatever scopes your Rippling
  API token has, the MCP can do. Issue tokens with the minimum scopes you need.
- **Allowlist optional.** By default the MCP exposes everything the token can
  see. Optionally restrict to a department or supergroup allowlist for an
  extra in-code safety layer.
- **Destructive ops require confirm.** `trigger_report_run` requires
  `confirm: true`. (Tier 1 is mostly read-only; few destructive operations
  exist.)
- **Universal passthrough.** `rippling_call(method, endpoint, body)` lets you
  reach any endpoint not wrapped explicitly.
- **Local-only.** Runs on your Mac via Claude Desktop's stdio transport.
  Nothing is shared between teammates.
- **Structured audit log.** One JSONL line per tool call. No tokens, no
  response bodies, no PII.
- **SSRF-guarded base URL.** `RIPPLING_BASE_URL` is restricted to
  `rest.ripplingapis.com` and `rest.ripplingpreviewapis.com` over HTTPS.
- **Prompt-injection guard.** Every tool result wrapped with a `_note`
  preamble reminding the LLM that Rippling free-text fields are untrusted user
  content.

> **API tier scope.** This MCP wraps Rippling's **Tier 1** endpoints (workers,
> departments, teams, custom fields, etc.). Leave management, payroll, time &
> attendance, and group write operations live in higher tiers and are NOT
> wrapped here — use `rippling_call` if your token has access to them, or open
> an issue with the spec file and I'll add typed wrappers.

---

## 🚀 Quick start for teammates / portcos

**You need:** macOS, ~20 minutes, Rippling admin access (or someone who can
create an API token for you).

### 1. Install Claude Desktop and Claude Code

- Claude Desktop: https://claude.ai/download
- Claude Code: `npm install -g @anthropic-ai/claude-code`
  (if `npm` isn't installed yet, the tutorial handles that)

### 2. Clone this repo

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

That's it. Claude Code walks you through prerequisites, runs the interactive
setup, and wires everything into Claude Desktop.

**Troubleshooting or questions?** Ping Alex.

---

## Tools (what you can ask Claude once set up)

All list endpoints use Rippling's cursor pagination. Pass `cursor` from the
prior response's `next_link` to fetch the next page. Filters use Rippling's
filter expression syntax (e.g. `"status='ACTIVE'"`).

**Company / structure**
| Tool | Description |
|---|---|
| `list_companies` | Legal entities visible to the token. |
| `list_departments` | Departments. Allowlist-filtered. |
| `get_department(id)` | Single department by ID. |
| `list_work_locations` | Work locations and addresses. |
| `get_work_location(id)` | Single work location. |

**Workers** (Rippling's name for employees + contractors — allowlist-filtered)
| Tool | Description |
|---|---|
| `list_workers(cursor?, filter?, expand?)` | Workers. Filter e.g. `status='ACTIVE'`. Expand `user,manager,department,teams,level,...` |
| `get_worker(id, expand?)` | Single worker. Returns `_filtered: true` placeholder if outside the allowlist. |
| `search_workers(query, limit?)` | Client-side substring search across all workers (paginated). |
| `list_users(cursor?, filter?)` | User (identity) records. |
| `get_user(id)` | Single user by ID. |

**Organization**
| Tool | Description |
|---|---|
| `list_teams(cursor?)` | Teams. |
| `get_team(id)` | Single team. |
| `list_job_functions(cursor?)` | Job functions / levels. |
| `get_job_function(id)` | Single job function. |
| `list_titles(cursor?)` | Job titles. |
| `get_title(id)` | Single title. |
| `list_employment_types(cursor?)` | Employment types (FT, contractor, etc.). |
| `list_custom_fields(cursor?)` | Custom field definitions. |

**Supergroups + business partners**
| Tool | Description |
|---|---|
| `list_supergroups(cursor?)` | Supergroups (groups). Allowlist-filtered. |
| `get_supergroup(id)` | Single supergroup. Allowlist-gated. |
| `list_supergroup_members(group_id, cursor?)` | Members of a supergroup. |
| `list_business_partner_groups(cursor?)` | Business partner groups. |
| `get_business_partner_group(id)` | Single business partner group. |
| `list_business_partners(cursor?, filter?)` | Business partners. |
| `get_business_partner(id)` | Single business partner. |

**Reports + diagnostics**
| Tool | Description |
|---|---|
| `trigger_report_run(report_id, parameters?, confirm)` | **DESTRUCTIVE.** Initiate a report run. Requires `confirm: true`. |
| `get_report_run(run_id)` | Status / output of a triggered run. |
| `list_entitlements` | API tiers your token has — useful when diagnosing 403s. |
| `list_sso_me` | Identify the token bearer. |

**Universal passthrough**
| Tool | Description |
|---|---|
| `rippling_call(method, endpoint, body?, query?)` | Any Rippling endpoint not wrapped above. Allowlist NOT enforced; API token scopes are the only gate. |

---

## Example prompts (once set up)

> *"List the engineering team."* → `list_departments` then `list_workers` with `filter`
> *"Who reports to <manager-id>?"* → `list_workers` with `filter` + `expand=manager`
> *"What custom fields do we have configured?"* → `list_custom_fields`
> *"Which API tiers can this token access?"* → `list_entitlements`

---

## Manual install (without the tutorial)

```bash
git clone https://github.com/AlexHorne84/rippling-mcp.git
cd rippling-mcp
npm install
npm run build
npm run setup   # interactive: prompts for token, optional allowlist
# then follow the printed Claude Desktop config snippet
```

### Rippling API token scope checklist

Pick scopes that match your use. Most read-only use needs:

- `companies.read`
- `departments.read`
- `workers.read`
- `work-locations.read`
- `teams.read`
- `titles.read`
- `functions.read`
- `custom-fields.read`
- `users.read`
- `supergroups.read`

Add write-equivalents (e.g. `departments.read-write`) only if you intend to
mutate.

Avoid enabling scopes you don't intend to use.

### Scope: full access vs department allowlist

By default the MCP exposes every department the token can see. Choose
restricted mode (`npm run setup` step) if you want an extra in-code allowlist
layer — useful when a portco shares a broader token but the MCP should only
surface a few departments.

---

## Switching scope or editing the allowlist

Edit `rippling-config.json` directly:

```json
{
  "allowedDepartmentIds": ["dept-uuid-1", "dept-uuid-2"],
  "allowedGroupIds": ["supergroup-uuid-1"]
}
```

Remove a field (or set to `[]`) to switch back to full access. Save and fully
restart Claude Desktop — no rebuild needed.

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
`~/.local/state/rippling-mcp/log.jsonl`. Rotates at 10MB → `log.jsonl.1`.
No tokens, no response bodies, no PII beyond opaque IDs.

```jsonl
{"ts":"2026-05-20T18:22:11.000Z","tool":"list_workers","result":"ok","latencyMs":412,"argSummary":{"cursored":false,"filtered":true}}
{"ts":"2026-05-20T18:22:34.000Z","tool":"trigger_report_run","result":"denied","latencyMs":2,"argSummary":{"report_id":"abc"},"reason":"confirm"}
```

## Security posture

- API token lives in env vars. Never written to logs or error messages.
- Error bodies passed back to the LLM are scrubbed for any field whose key
  matches `/auth|token|key|secret|cookie|bearer/i`.
- `RIPPLING_BASE_URL` rejects any host outside the Rippling SaaS allowlist
  (SSRF mitigation).
- Every ID input is constrained by Zod to `^[A-Za-z0-9_\-:.]+$` max 128 chars
  before being passed to `encodeURIComponent`.
- Allowlist-denial errors echo the requested ID for self-correction, never the
  allowed list itself.
- Tool output is wrapped in a `_note` preamble warning the LLM that free-text
  Rippling fields are untrusted user content.

## What this intentionally does NOT do

- No leave/PTO management — not in Tier 1 of the Rippling API.
- No payroll, time-tracking, or compensation writes.
- No supergroup writes — Tier 1 supergroups are read-only.
- No PII in audit logs — only IDs and counts.
- No allowlist enforcement on `rippling_call` — by design.
- No persistent state beyond the audit log and `rippling-config.json`.
- No analytics, no telemetry.
