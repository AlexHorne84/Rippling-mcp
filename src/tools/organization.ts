import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import { defineTool } from "../define-tool.js";

const pagination = {
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
};

export function registerOrganizationTools(server: McpServer, client: RipplingClient): void {
  defineTool(server, {
    name: "list_teams",
    description: "List teams with subteam relationships.",
    schema: {},
    handler: () => client.call("/teams"),
  });

  defineTool(server, {
    name: "list_levels",
    description: "List position levels (IC, Manager, Executive, etc.).",
    schema: pagination,
    handler: ({ limit, offset }) => client.call("/levels", { query: { limit, offset } }),
  });

  defineTool(server, {
    name: "list_custom_fields",
    description: "List custom field definitions configured in Rippling.",
    schema: pagination,
    handler: ({ limit, offset }) =>
      client.call("/custom_fields", { query: { limit, offset } }),
  });
}
