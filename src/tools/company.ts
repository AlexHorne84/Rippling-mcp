import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import type { RipplingConfig } from "../config.js";
import { defineTool } from "../define-tool.js";
import { filterByDepartment } from "../guards.js";

const paginationSchema = {
  limit: z.number().int().min(1).max(100).optional().describe("Max results per page (1-100)"),
  offset: z.number().int().min(0).optional().describe("Pagination offset"),
};

export function registerCompanyTools(
  server: McpServer,
  client: RipplingClient,
  config: RipplingConfig
): void {
  defineTool(server, {
    name: "get_company",
    description: "Get current company details: name, EIN, address, primary locations.",
    schema: {},
    handler: () => client.call("/companies/current"),
  });

  defineTool(server, {
    name: "list_departments",
    description:
      "List departments. If an allowlist is configured, only departments in the allowlist are returned.",
    schema: paginationSchema,
    argSummary: ({ limit, offset }) => ({
      ...(limit !== undefined ? { limit } : {}),
      ...(offset !== undefined ? { offset } : {}),
    }),
    handler: async ({ limit, offset }) => {
      const rows = await client.call<Array<Record<string, unknown>>>("/departments", {
        query: { limit, offset },
      });
      if (!Array.isArray(rows)) return rows;
      return filterByDepartment(config, rows, (r) => {
        const id = r.id ?? r.departmentId;
        return typeof id === "string" ? id : undefined;
      });
    },
  });

  defineTool(server, {
    name: "list_work_locations",
    description: "List work locations and their addresses.",
    schema: {},
    handler: () => client.call("/work_locations"),
  });
}
