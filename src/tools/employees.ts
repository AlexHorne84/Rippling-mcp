import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import type { RipplingConfig } from "../config.js";
import { defineTool } from "../define-tool.js";
import { filterByDepartment, idSchema } from "../guards.js";

const cursor = z.string().min(1).max(2048).optional();
const filter = z.string().min(1).max(2048).optional();
const expand = z.string().min(1).max(2048).optional();
const orderBy = z.string().min(1).max(64).optional();

function getWorkerDepartmentId(row: Record<string, unknown>): string | undefined {
  const d = row.department;
  if (typeof d === "string") return d;
  if (d && typeof d === "object") {
    const inner = (d as Record<string, unknown>).id;
    if (typeof inner === "string") return inner;
  }
  return undefined;
}

export function registerWorkerTools(
  server: McpServer,
  client: RipplingClient,
  config: RipplingConfig
): void {
  defineTool(server, {
    name: "list_workers",
    description:
      "List workers (Rippling's name for employees + contractors). Cursor-paginated. " +
      "Filterable by status, work_email, user_id, created_at, updated_at. " +
      "Allowlist-filtered by department if configured.",
    schema: {
      cursor,
      filter: filter.describe(
        "e.g. \"status='ACTIVE'\" or \"work_email='alice@co.com'\""
      ),
      expand: expand.describe(
        "Comma-separated: user, manager, legal_entity, employment_type, compensation, department, teams, level, custom_fields, business_partners"
      ),
      order_by: orderBy,
    },
    argSummary: ({ cursor: c, filter: f }) => ({
      cursored: c ? true : false,
      filtered: f ? true : false,
    }),
    handler: async ({ cursor: c, filter: f, expand: e, order_by: o }) => {
      const page = await client.list<Record<string, unknown>>("/workers/", {
        cursor: c,
        filter: f,
        expand: e,
        order_by: o,
      });
      const filtered = filterByDepartment(config, page.results ?? [], getWorkerDepartmentId);
      return { ...page, results: filtered };
    },
  });

  defineTool(server, {
    name: "get_worker",
    description: "Get a single worker by ID. Allowlist-gated by the worker's department.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: async ({ id, expand: e }) => {
      const row = await client.call<Record<string, unknown>>(
        `/workers/${encodeURIComponent(id)}/`,
        { query: { expand: e } }
      );
      if (config.allowedDepartmentIds !== null && row && typeof row === "object") {
        const d = getWorkerDepartmentId(row);
        if (!d || !config.allowedDepartmentIds.includes(d)) {
          return {
            _filtered: true,
            note:
              "Worker is outside the configured department allowlist. Edit rippling-config.json to widen access.",
          };
        }
      }
      return row;
    },
  });

  defineTool(server, {
    name: "search_workers",
    description:
      "Paginate through all workers and filter client-side by name, email, or title (case-insensitive substring). " +
      "Allowlist-filtered. For an exact-match server-side search, use list_workers with a filter expression.",
    schema: {
      query: z.string().min(1).max(256),
      limit: z.number().int().min(1).max(100).optional(),
    },
    argSummary: ({ limit }) => ({ ...(limit !== undefined ? { limit } : {}) }),
    handler: async ({ query, limit }) => {
      const cap = limit ?? 10;
      const needle = query.toLowerCase();
      const all = await client.listAll<Record<string, unknown>>("/workers/", {}, 50);
      const visible = filterByDepartment(config, all, getWorkerDepartmentId);
      const matches = visible.filter((w) => {
        const fields = [
          w.work_email,
          w.personal_email,
          w.title,
          (w.user as Record<string, unknown> | undefined)?.first_name,
          (w.user as Record<string, unknown> | undefined)?.last_name,
          (w.user as Record<string, unknown> | undefined)?.preferred_name,
          (w.user as Record<string, unknown> | undefined)?.email,
        ];
        return fields.some(
          (f) => typeof f === "string" && f.toLowerCase().includes(needle)
        );
      });
      return {
        totalMatches: matches.length,
        truncated: matches.length > cap,
        results: matches.slice(0, cap),
      };
    },
  });

  defineTool(server, {
    name: "list_users",
    description: "List user (identity) records.",
    schema: { cursor, filter, expand, order_by: orderBy },
    handler: ({ cursor: c, filter: f, expand: e, order_by: o }) =>
      client.list("/users/", { cursor: c, filter: f, expand: e, order_by: o }),
  });

  defineTool(server, {
    name: "get_user",
    description: "Get a single user by ID.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand: e }) =>
      client.call(`/users/${encodeURIComponent(id)}/`, { query: { expand: e } }),
  });
}
