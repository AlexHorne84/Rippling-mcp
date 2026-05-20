import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import { defineTool } from "../define-tool.js";
import { idSchema } from "../guards.js";

const cursor = z.string().min(1).max(2048).optional();
const expand = z.string().min(1).max(2048).optional();
const order_by = z.string().min(1).max(64).optional();

export function registerOrganizationTools(server: McpServer, client: RipplingClient): void {
  defineTool(server, {
    name: "list_teams",
    description: "List teams. Cursor-paginated.",
    schema: { cursor, expand, order_by },
    handler: ({ cursor: c, expand: e, order_by: o }) =>
      client.list("/teams/", { cursor: c, expand: e, order_by: o }),
  });

  defineTool(server, {
    name: "get_team",
    description: "Get a single team by ID.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand: e }) =>
      client.call(`/teams/${encodeURIComponent(id)}/`, { query: { expand: e } }),
  });

  defineTool(server, {
    name: "list_job_functions",
    description: "List job functions / levels (e.g. Engineering IC, Manager).",
    schema: { cursor, expand, order_by },
    handler: ({ cursor: c, expand: e, order_by: o }) =>
      client.list("/job-functions/", { cursor: c, expand: e, order_by: o }),
  });

  defineTool(server, {
    name: "get_job_function",
    description: "Get a single job function by ID.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand: e }) =>
      client.call(`/job-functions/${encodeURIComponent(id)}/`, { query: { expand: e } }),
  });

  defineTool(server, {
    name: "list_titles",
    description: "List job titles.",
    schema: { cursor, expand, order_by },
    handler: ({ cursor: c, expand: e, order_by: o }) =>
      client.list("/titles/", { cursor: c, expand: e, order_by: o }),
  });

  defineTool(server, {
    name: "get_title",
    description: "Get a single title by ID.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand: e }) =>
      client.call(`/titles/${encodeURIComponent(id)}/`, { query: { expand: e } }),
  });

  defineTool(server, {
    name: "list_employment_types",
    description: "List employment types (full-time, contractor, etc.).",
    schema: { cursor },
    handler: ({ cursor: c }) => client.list("/employment-types/", { cursor: c }),
  });

  defineTool(server, {
    name: "list_custom_fields",
    description: "List custom field definitions configured in Rippling.",
    schema: { cursor },
    handler: ({ cursor: c }) => client.list("/custom-fields/", { cursor: c }),
  });
}
