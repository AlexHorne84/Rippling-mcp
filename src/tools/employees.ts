import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import type { RipplingConfig } from "../config.js";
import { defineTool } from "../define-tool.js";
import { filterByDepartment, idSchema } from "../guards.js";

function getEmployeeDepartmentId(row: Record<string, unknown>): string | undefined {
  const d = row.department ?? row.departmentId;
  if (typeof d === "string") return d;
  if (d && typeof d === "object") {
    const inner = (d as Record<string, unknown>).id;
    if (typeof inner === "string") return inner;
  }
  return undefined;
}

export function registerEmployeeTools(
  server: McpServer,
  client: RipplingClient,
  config: RipplingConfig
): void {
  defineTool(server, {
    name: "list_employees",
    description:
      "List active employees. If a department allowlist is configured, the result is filtered to those departments.",
    schema: {
      limit: z.number().int().min(1).max(100).optional(),
      offset: z.number().int().min(0).optional(),
    },
    argSummary: ({ limit, offset }) => ({
      ...(limit !== undefined ? { limit } : {}),
      ...(offset !== undefined ? { offset } : {}),
    }),
    handler: async ({ limit, offset }) => {
      const rows = await client.call<Array<Record<string, unknown>>>("/employees", {
        query: { limit, offset },
      });
      if (!Array.isArray(rows)) return rows;
      return filterByDepartment(config, rows, getEmployeeDepartmentId);
    },
  });

  defineTool(server, {
    name: "get_employee",
    description: "Get a single employee by role ID. Allowlist-gated by the employee's department.",
    schema: { employeeId: idSchema.describe("The employee's role ID") },
    argSummary: ({ employeeId }) => ({ employeeId }),
    handler: async ({ employeeId }) => {
      const row = await client.call<Record<string, unknown>>(
        `/employees/${encodeURIComponent(employeeId)}`
      );
      if (config.allowedDepartmentIds !== null && row && typeof row === "object") {
        const d = getEmployeeDepartmentId(row);
        if (!d || !config.allowedDepartmentIds.includes(d)) {
          return {
            _filtered: true,
            note:
              "Employee is outside the configured department allowlist. Edit rippling-config.json to widen access.",
          };
        }
      }
      return row;
    },
  });

  defineTool(server, {
    name: "list_all_employees",
    description:
      "List all employees including terminated. Allowlist-filtered if configured.",
    schema: {
      limit: z.number().int().min(1).max(100).optional(),
      offset: z.number().int().min(0).optional(),
      ein: z.string().min(1).max(64).optional().describe("Filter by EIN"),
    },
    argSummary: ({ limit, offset, ein }) => ({
      ...(limit !== undefined ? { limit } : {}),
      ...(offset !== undefined ? { offset } : {}),
      ...(ein !== undefined ? { ein } : {}),
    }),
    handler: async ({ limit, offset, ein }) => {
      const rows = await client.call<Array<Record<string, unknown>>>(
        "/employees/include_terminated",
        { query: { limit, offset, ein } }
      );
      if (!Array.isArray(rows)) return rows;
      return filterByDepartment(config, rows, getEmployeeDepartmentId);
    },
  });

  defineTool(server, {
    name: "search_employees",
    description:
      "Search active employees by name, email, title, or department (client-side over paginated list). Allowlist-filtered.",
    schema: {
      query: z.string().min(1).max(256).describe("Search query"),
      limit: z.number().int().min(1).max(100).optional().describe("Max matches to return (default 10)"),
    },
    argSummary: ({ limit }) => ({ ...(limit !== undefined ? { limit } : {}) }),
    handler: async ({ query, limit }) => {
      const cap = limit ?? 10;
      const needle = query.toLowerCase();
      const all: Array<Record<string, unknown>> = [];
      let offset = 0;
      const pageSize = 100;
      while (true) {
        const page = await client.call<Array<Record<string, unknown>>>("/employees", {
          query: { limit: pageSize, offset },
        });
        if (!Array.isArray(page) || page.length === 0) break;
        all.push(...page);
        if (page.length < pageSize) break;
        offset += pageSize;
        if (all.length > 5000) break;
      }
      const visible = filterByDepartment(config, all, getEmployeeDepartmentId);
      const matches = visible.filter((e) => {
        const fields = [
          e.name,
          e.firstName,
          e.lastName,
          e.preferredFirstName,
          e.preferredLastName,
          e.workEmail,
          e.personalEmail,
          e.title,
          e.department,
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
}
