import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import { defineTool } from "../define-tool.js";
import { confirmSchema, idSchema, requireConfirm } from "../guards.js";

export function registerReportTools(server: McpServer, client: RipplingClient): void {
  defineTool(server, {
    name: "trigger_report_run",
    description:
      "Trigger a Rippling report run. DESTRUCTIVE (initiates a background job) — requires confirm: true.",
    schema: {
      report_id: idSchema,
      parameters: z.record(z.unknown()).optional().describe("Report-specific parameters object"),
      confirm: confirmSchema,
    },
    argSummary: ({ report_id }) => ({ report_id }),
    handler: async ({ report_id, parameters, confirm }) => {
      requireConfirm("trigger_report_run", confirm);
      return client.call("/report-runs/", {
        method: "POST",
        body: { report_id, parameters: parameters ?? {} },
      });
    },
  });

  defineTool(server, {
    name: "get_report_run",
    description: "Get the status / output of a previously triggered report run.",
    schema: { run_id: idSchema },
    argSummary: ({ run_id }) => ({ run_id }),
    handler: ({ run_id }) =>
      client.call(`/report-runs/${encodeURIComponent(run_id)}/`),
  });

  defineTool(server, {
    name: "list_entitlements",
    description:
      "List API entitlements (which API tiers the current token has access to). Useful for diagnosing 403 errors.",
    schema: {},
    handler: () => client.list("/entitlements/"),
  });

  defineTool(server, {
    name: "list_sso_me",
    description: "Identify the token bearer / token metadata.",
    schema: {},
    handler: () => client.list("/sso-me/"),
  });
}
