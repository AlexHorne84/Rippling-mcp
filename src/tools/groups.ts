import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import type { RipplingConfig } from "../config.js";
import { defineTool } from "../define-tool.js";
import {
  assertGroupAllowed,
  confirmSchema,
  idSchema,
  requireConfirm,
} from "../guards.js";

export function registerGroupTools(
  server: McpServer,
  client: RipplingClient,
  config: RipplingConfig
): void {
  defineTool(server, {
    name: "list_groups",
    description:
      "List all groups visible to the API token. Filtered to the allowlist if one is configured.",
    schema: {},
    handler: async () => {
      const rows = await client.call<Array<Record<string, unknown>>>("/groups");
      if (!Array.isArray(rows) || config.allowedGroupIds === null) return rows;
      const allow = new Set(config.allowedGroupIds);
      return rows.filter((r) => {
        const id = r.id ?? r.groupId ?? r.spokeId;
        return typeof id === "string" && allow.has(id);
      });
    },
  });

  defineTool(server, {
    name: "create_group",
    description:
      "Create a new group. DESTRUCTIVE (writes data) — requires confirm: true.",
    schema: {
      name: z.string().min(1).max(256),
      spokeId: idSchema.describe("Unique identifier from your system"),
      userIds: z.array(idSchema).min(0).max(5000),
      confirm: confirmSchema,
    },
    argSummary: ({ name, spokeId, userIds }) => ({
      spokeId,
      name,
      userCount: userIds.length,
    }),
    handler: async ({ name, spokeId, userIds, confirm }) => {
      requireConfirm("create_group", confirm);
      return client.call("/groups", {
        method: "POST",
        body: { name, spokeId, userIds },
      });
    },
  });

  defineTool(server, {
    name: "update_group",
    description:
      "Update a group's name or members. Allowlist-gated. DESTRUCTIVE — requires confirm: true.",
    schema: {
      groupId: idSchema,
      name: z.string().min(1).max(256).optional(),
      userIds: z.array(idSchema).min(0).max(5000).optional(),
      confirm: confirmSchema,
    },
    argSummary: ({ groupId, userIds }) => ({
      groupId,
      ...(userIds !== undefined ? { userCount: userIds.length } : {}),
    }),
    handler: async ({ groupId, name, userIds, confirm }) => {
      requireConfirm("update_group", confirm);
      assertGroupAllowed(config, groupId);
      const body: Record<string, unknown> = {};
      if (name !== undefined) body.name = name;
      if (userIds !== undefined) body.userIds = userIds;
      return client.call(`/groups/${encodeURIComponent(groupId)}`, {
        method: "PUT",
        body,
      });
    },
  });

  defineTool(server, {
    name: "delete_group",
    description:
      "Delete a group permanently. DESTRUCTIVE — requires confirm: true. Allowlist-gated.",
    schema: {
      groupId: idSchema,
      confirm: confirmSchema,
    },
    argSummary: ({ groupId }) => ({ groupId }),
    handler: async ({ groupId, confirm }) => {
      requireConfirm("delete_group", confirm);
      assertGroupAllowed(config, groupId);
      await client.call(`/groups/${encodeURIComponent(groupId)}`, { method: "DELETE" });
      return { deleted: groupId };
    },
  });
}
