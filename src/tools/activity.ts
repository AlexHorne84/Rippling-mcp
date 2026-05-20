import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import { defineTool } from "../define-tool.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function registerActivityTools(server: McpServer, client: RipplingClient): void {
  defineTool(server, {
    name: "get_company_activity",
    description: "Activity events: hires, role changes, terminations. Optional date filters.",
    schema: {
      startDate: isoDate.optional(),
      endDate: isoDate.optional(),
      limit: z.number().int().min(1).max(1000).optional(),
    },
    argSummary: ({ limit }) => ({ ...(limit !== undefined ? { limit } : {}) }),
    handler: ({ startDate, endDate, limit }) =>
      client.call("/company_activity", { query: { startDate, endDate, limit } }),
  });
}
