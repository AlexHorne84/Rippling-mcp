import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { RipplingClient } from "../client.js";
import { defineTool } from "../define-tool.js";

const endpointSchema = z
  .string()
  .min(1)
  .max(512)
  .regex(/^\/?[A-Za-z0-9_\-./]+$/, "Endpoint must be a relative path on the Rippling API");

const methodSchema = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]);

export function registerPassthroughTools(
  server: McpServer,
  client: RipplingClient
): void {
  defineTool(server, {
    name: "rippling_call",
    description:
      "Universal passthrough to any Rippling Platform API endpoint not wrapped explicitly. " +
      "The API token's scopes are the only access gate (the in-code allowlist is NOT enforced here). " +
      "Use sparingly. Examples: GET /companies/current, GET /custom_fields, POST /groups.",
    schema: {
      method: methodSchema,
      endpoint: endpointSchema.describe("Relative endpoint path, e.g. /custom_fields"),
      body: z.unknown().optional().describe("JSON body for write methods"),
      query: z
        .record(z.union([z.string(), z.number(), z.boolean()]))
        .optional()
        .describe("Querystring params as a flat object"),
    },
    argSummary: ({ method, endpoint }) => ({ method, endpoint }),
    handler: ({ method, endpoint, body, query }) =>
      client.passthrough(method, endpoint, body, query),
  });
}
