import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import type { RipplingConfig } from "../config.js";
import { defineTool } from "../define-tool.js";
import { assertGroupAllowed, idSchema } from "../guards.js";

const cursor = z.string().min(1).max(2048).optional();
const filter = z.string().min(1).max(2048).optional();
const expand = z.string().min(1).max(2048).optional();

export function registerGroupTools(
  server: McpServer,
  client: RipplingClient,
  config: RipplingConfig
): void {
  defineTool(server, {
    name: "list_supergroups",
    description:
      "List supergroups (Rippling's name for groups). Read-only in Tier 1 API. " +
      "Filtered by the configured allowlist when set.",
    schema: { cursor, expand },
    handler: async ({ cursor: c, expand: e }) => {
      const page = await client.list<Record<string, unknown>>("/supergroups/", {
        cursor: c,
        expand: e,
      });
      if (config.allowedGroupIds === null) return page;
      const allow = new Set(config.allowedGroupIds);
      return {
        ...page,
        results: (page.results ?? []).filter((r) => {
          const id = r.id;
          return typeof id === "string" && allow.has(id);
        }),
      };
    },
  });

  defineTool(server, {
    name: "get_supergroup",
    description: "Get a single supergroup by ID. Allowlist-gated.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand: e }) => {
      assertGroupAllowed(config, id);
      return client.call(`/supergroups/${encodeURIComponent(id)}/`, {
        query: { expand: e },
      });
    },
  });

  defineTool(server, {
    name: "list_supergroup_members",
    description: "List members of a supergroup. Allowlist-gated.",
    schema: { group_id: idSchema, cursor },
    argSummary: ({ group_id }) => ({ group_id }),
    handler: ({ group_id, cursor: c }) => {
      assertGroupAllowed(config, group_id);
      return client.list(
        `/supergroups/${encodeURIComponent(group_id)}/members/`,
        { cursor: c }
      );
    },
  });

  defineTool(server, {
    name: "list_business_partner_groups",
    description: "List business partner groups (Rippling Tier 1).",
    schema: { cursor, expand, filter },
    handler: ({ cursor: c, expand: e, filter: f }) =>
      client.list("/business-partner-groups/", { cursor: c, expand: e, filter: f }),
  });

  defineTool(server, {
    name: "get_business_partner_group",
    description: "Get a single business partner group by ID.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand: e }) =>
      client.call(`/business-partner-groups/${encodeURIComponent(id)}/`, {
        query: { expand: e },
      }),
  });

  defineTool(server, {
    name: "list_business_partners",
    description: "List business partners (people in business partner groups).",
    schema: { cursor, expand, filter },
    handler: ({ cursor: c, expand: e, filter: f }) =>
      client.list("/business-partners/", { cursor: c, expand: e, filter: f }),
  });

  defineTool(server, {
    name: "get_business_partner",
    description: "Get a single business partner by ID.",
    schema: { id: idSchema, expand },
    argSummary: ({ id }) => ({ id }),
    handler: ({ id, expand: e }) =>
      client.call(`/business-partners/${encodeURIComponent(id)}/`, {
        query: { expand: e },
      }),
  });
}
