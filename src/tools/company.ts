import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import type { RipplingConfig } from "../config.js";
import { defineTool } from "../define-tool.js";
import { filterByDepartment, idSchema } from "../guards.js";

const cursorSchema = z.string().min(1).max(2048).optional().describe("Pagination cursor");
const filterSchema = z.string().min(1).max(2048).optional().describe("Server-side filter expression");
const expandSchema = z.string().min(1).max(2048).optional().describe("Comma-separated fields to expand");

export function registerCompanyTools(
  server: McpServer,
  client: RipplingClient,
  config: RipplingConfig
): void {
  defineTool(server, {
    name: "list_companies",
    description: "List companies/legal entities visible to the API token.",
    schema: { cursor: cursorSchema, expand: expandSchema },
    handler: ({ cursor, expand }) =>
      client.list("/companies/", { cursor, expand }),
  });

  defineTool(server, {
    name: "list_departments",
    description:
      "List departments. Cursor-paginated. If a department allowlist is configured, " +
      "results are filtered to that allowlist.",
    schema: {
      cursor: cursorSchema,
      expand: expandSchema.describe("e.g. 'parent,department_hierarchy'"),
      order_by: z.string().min(1).max(64).optional(),
    },
    argSummary: ({ cursor }) => ({ cursored: cursor ? true : false }),
    handler: async ({ cursor, expand, order_by }) => {
      const page = await client.list<Record<string, unknown>>("/departments/", {
        cursor,
        expand,
        order_by,
      });
      const filtered = filterByDepartment(config, page.results ?? [], (r) => {
        const id = r.id;
        return typeof id === "string" ? id : undefined;
      });
      return { ...page, results: filtered };
    },
  });

  defineTool(server, {
    name: "get_department",
    description: "Get a single department by ID.",
    schema: {
      id: idSchema,
      expand: expandSchema.describe("e.g. 'parent,department_hierarchy'"),
    },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand }) =>
      client.call(`/departments/${encodeURIComponent(id)}/`, {
        query: { expand },
      }),
  });

  defineTool(server, {
    name: "list_work_locations",
    description: "List work locations and their addresses.",
    schema: { cursor: cursorSchema, filter: filterSchema },
    handler: ({ cursor, filter }) =>
      client.list("/work-locations/", { cursor, filter }),
  });

  defineTool(server, {
    name: "get_work_location",
    description: "Get a single work location by ID.",
    schema: { id: idSchema },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id }) => client.call(`/work-locations/${encodeURIComponent(id)}/`),
  });
}
