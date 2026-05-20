import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import { defineTool } from "../define-tool.js";
import { confirmSchema, idSchema, requireConfirm } from "../guards.js";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be ISO format YYYY-MM-DD");

export function registerLeaveTools(server: McpServer, client: RipplingClient): void {
  defineTool(server, {
    name: "get_leave_balances",
    description: "Get leave balances (PTO, sick, etc.) for an employee by role ID.",
    schema: { roleId: idSchema.describe("The employee's role ID") },
    argSummary: ({ roleId }) => ({ roleId }),
    handler: ({ roleId }) =>
      client.call(`/leave_balances/${encodeURIComponent(roleId)}`),
  });

  defineTool(server, {
    name: "list_leave_requests",
    description: "List leave requests with optional filters.",
    schema: {
      status: z.enum(["PENDING", "APPROVED", "DECLINED"]).optional(),
      startDate: isoDate.optional(),
      endDate: isoDate.optional(),
      requestedBy: idSchema.optional().describe("Filter to a specific requester role ID"),
      limit: z.number().int().min(1).max(100).optional(),
      offset: z.number().int().min(0).optional(),
    },
    argSummary: ({ status, limit, offset }) => ({
      ...(status !== undefined ? { status } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(offset !== undefined ? { offset } : {}),
    }),
    handler: ({ status, startDate, endDate, requestedBy, limit, offset }) =>
      client.call("/leave_requests", {
        query: { status, startDate, endDate, requestedBy, limit, offset },
      }),
  });

  defineTool(server, {
    name: "list_leave_types",
    description: "List leave types configured for the company.",
    schema: {},
    handler: () => client.call("/company_leave_types"),
  });

  defineTool(server, {
    name: "process_leave_request",
    description:
      "Approve or decline a pending leave request. DESTRUCTIVE — requires confirm: true.",
    schema: {
      requestId: idSchema.describe("The leave request ID"),
      action: z.enum(["APPROVE", "DECLINE"]),
      confirm: confirmSchema,
    },
    argSummary: ({ requestId, action }) => ({ requestId, action }),
    handler: async ({ requestId, action, confirm }) => {
      requireConfirm("process_leave_request", confirm);
      return client.call(`/leave_requests/${encodeURIComponent(requestId)}/process`, {
        method: "POST",
        body: { status: action === "APPROVE" ? "APPROVED" : "DECLINED" },
      });
    },
  });
}
