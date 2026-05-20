# Setup tutorial (for Claude Code)

> **You are Claude Code. The user just cloned this repo and asked you to walk them
> through setup. Treat them as a non-technical user — no prior experience with Node,
> terminals, or MCP. Go step by step, wait for confirmation between steps, and
> diagnose errors as they come up. Do NOT run all steps at once. Do NOT assume
> anything works — verify each step before moving on.**

---

## Goal

By the end of this tutorial, the user will have:

1. A working local copy of `rippling-mcp` (Rippling HRIS connector — read by
   default, writes also possible if their API token allows them).
2. Their own Rippling API token. Recommended starting scope is read-only; add
   write scopes later if/when they want to approve leave or edit groups from
   chat.
3. A config file describing access scope. By default this exposes every
   department the token can see; optionally they can restrict to a specific
   list of department IDs.
4. Claude Desktop wired up to use the MCP, so they can ask Claude about people,
   leave, and org structure in natural language.

This is **local-only** — no shared server, no cloud. Each teammate runs their
own copy with their own token. Nothing leaves their machine except direct
Rippling API calls.

---

## Step 0 — Orient the user (before any commands)

Greet them and explain in plain language what they're about to do:

> "Hi! I'm going to walk you through setting up a local Rippling connector for
> Claude. This takes about 15-20 minutes and we'll do it together, step by step.
>
> By the end, you'll be able to ask Claude questions like *'what's Alice's PTO
> balance?'* or *'show me everyone on the engineering team'* and get a real
> answer from Rippling — without pasting anything in.
>
> Before we start, I need to check a few things on your machine. Ready?"

**Wait for their confirmation before running any commands.**

---

## Step 1 — Check prerequisites

Run these diagnostic commands and report results to the user:

```bash
which node
node --version
which npm
which git
```

### Decide based on results:

**If `node` is missing or the version is below 18:**

Ask the user: *"Node.js isn't installed yet (or is outdated). I recommend
installing it via Homebrew, which is the standard Mac package manager. Is that
okay with you?"*

If yes, check for Homebrew:

```bash
which brew
```

- If `brew` exists → run `brew install node`
- If `brew` doesn't exist → tell them to install Homebrew first from
  https://brew.sh/ (give them the single-line install command from that page),
  then restart their terminal, then come back.

**If `git` is missing:** `brew install git` (or same Homebrew check as above).

**If everything is installed:** Tell them "Great, all prerequisites installed"
and show the versions you found.

### Confirm they have Claude Desktop

Ask: *"Do you have the Claude Desktop app installed? If not, download it from
https://claude.ai/download and install it before we continue."*

**Wait for confirmation before moving on.**

---

## Step 2 — Install dependencies + build

From inside the `rippling-mcp` folder (you should already be here):

```bash
npm install
npm run build
```

`npm install` may take 30-60 seconds. `npm run build` should finish in a few
seconds and produce a `dist/` folder.

If either fails:
- ENOENT / permission errors → check current directory with `pwd`; user may
  have cloned elsewhere
- TypeScript compile errors → unexpected; show output and ask user to ping Alex

**Confirm `dist/index.js` exists before moving on.**

---

## Step 3 — Create a Rippling API token

Tell the user (do NOT run any commands here — this is a manual step on their
end):

> "Now I need you to get a Rippling API token. Here's how:
>
> 1. Open Rippling in your browser, signed in as an admin.
> 2. Go to **Settings** → **Custom Apps** (or **API Tokens**, depending on
>    your Rippling plan).
> 3. Click **Create API Token** (or **Create app** → API integration).
> 4. Name it `MCP - <your-name>` so you can revoke it later if needed.
> 5. Pick the scopes — see below.
> 6. Copy the token. **You will only see it once.** Save it in your password
>    manager.
>
> **Scope checklist (read-only, recommended starting point — this MCP wraps
> Rippling API Tier 1):**
> - `companies.read`
> - `departments.read`
> - `workers.read`
> - `work-locations.read`
> - `teams.read`
> - `titles.read`
> - `functions.read`
> - `custom-fields.read`
> - `users.read`
> - `supergroups.read`
>
> Add `*.read-write` only for resources you intend to mutate. Leave management,
> payroll, and time-tracking are NOT in Tier 1, so don't worry about those
> scopes here.
>
> Do not enable scopes you don't intend to use. You can always rotate the token
> later with more or fewer scopes.
>
> Let me know once you have the token in your clipboard or password manager."

**Wait for them to confirm they have the token. Do not ask them to paste it
into chat — they'll paste it directly into the setup script in Step 4.**

---

## Step 4 — Run the interactive setup

```bash
npm run setup
```

This will prompt for:
1. Their Rippling API token (paste, press enter)
2. Base URL (press enter for default; pick sandbox if they have a sandbox)
3. Whether to verify the token by hitting `/departments` (recommended: yes)
4. Whether to restrict to a department allowlist (recommended: no for first
   run — they can add one later once they see what `list_departments` returns)

If the token verification fails:
- 401 → wrong token, or scopes too narrow (missing "Departments Read")
- 403 → token valid but lacks scopes
- network error → check internet / corporate VPN

The script writes `rippling-config.json` and prints a Claude Desktop config
snippet at the end. Have them copy that snippet — they'll need it next.

---

## Step 5 — Wire into Claude Desktop

The setup script printed the path to their Claude Desktop config file. Open
it:

```bash
open "$HOME/Library/Application Support/Claude/claude_desktop_config.json"
```

(If the file doesn't exist yet, create it with `{}` as the contents first.)

Help them merge the printed snippet into the file. Specifically:

- If `mcpServers` already exists, add the `rippling` key into it.
- If the file is empty or `{}`, paste the entire snippet.

Then **fully quit Claude Desktop** (Cmd+Q — not just close the window) and
relaunch it.

---

## Step 6 — Smoke test

Open Claude Desktop. Start a new conversation. Type:

> "Use the Rippling MCP to list the first 3 departments."

If everything is wired up:
- Claude should call `list_departments(limit=3)` and return real data.
- Confirm the audit log captured the call:

  ```bash
  tail -1 ~/.local/state/rippling-mcp/log.jsonl
  ```

  You should see a JSON line with `tool: "list_departments"` and `result: "ok"`.

If Claude says it has no Rippling tools available:
- Did they fully quit + relaunch Claude Desktop?
- Did they save the config file?
- Run `node ~/path/to/rippling-mcp/dist/index.js` manually — if it errors with
  "RIPPLING_API_TOKEN is required", the env var isn't being passed through.
  Check the config snippet.

Then try one more, to verify the worker tool + filter:

> "List 5 active workers using Rippling, filtering by `status='ACTIVE'`."

Claude should call `list_workers(filter="status='ACTIVE'", cursor=undefined)`
and return real worker records. If the response includes free-text fields like
titles or names, the `_note` preamble (visible in the MCP debug panel) warns
the LLM to treat those as untrusted user content.

---

## Step 7 — Set expectations + next steps

Wrap up:

> "You're set up. A few things to know:
>
> - **Audit log:** every tool call is logged to
>   `~/.local/state/rippling-mcp/log.jsonl`. No tokens, no PII beyond IDs.
> - **Destructive ops require confirm.** If you ask Claude to approve a leave
>   request or delete a group, the first call will be denied with a 'requires
>   confirm: true' error. Tell Claude to retry with `confirm: true` once you've
>   reviewed the action.
> - **Allowlist:** you can edit `rippling-config.json` any time to restrict to
>   specific department or group IDs. No rebuild needed, just restart Claude
>   Desktop.
> - **Updates:** run `git pull && npm install && npm run build` periodically.
>
> Questions or issues? Ping Alex."

---

## Common errors

| Error | Cause | Fix |
|---|---|---|
| `RIPPLING_API_TOKEN is required` | env var not passed by Claude Desktop | check the `env` block in `claude_desktop_config.json` |
| `host must be one of rest.ripplingapis.com…` | wrong base URL | unset `RIPPLING_BASE_URL` or use the preview URL `https://rest.ripplingpreviewapis.com` |
| `Allowlist denied: department <id>` | the requested department isn't in your allowlist | add it to `rippling-config.json` or remove the allowlist field |
| `Destructive operation X requires { confirm: true }` | safety gate | retry the tool call with `confirm: true` |
| 401 on every call | token revoked / wrong | regenerate in Rippling, re-run `npm run setup` |
| 403 on specific call | token lacks that scope | add the scope in Rippling or skip that tool |
