import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { RipplingClient } from "./client.js";
import { loadConfig, type RipplingConfig } from "./config.js";
import { registerCompanyTools } from "./tools/company.js";
import { registerWorkerTools } from "./tools/employees.js";
import { registerOrganizationTools } from "./tools/organization.js";
import { registerGroupTools } from "./tools/groups.js";
import { registerReportTools } from "./tools/reports.js";
import { registerPassthroughTools } from "./tools/passthrough.js";

export const SERVER_NAME = "rippling-mcp";
export const SERVER_VERSION = "0.2.0";

export function createServer(config?: RipplingConfig): McpServer {
  const resolved = config ?? loadConfig();
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  const client = new RipplingClient(resolved);

  registerCompanyTools(server, client, resolved);
  registerWorkerTools(server, client, resolved);
  registerOrganizationTools(server, client);
  registerGroupTools(server, client, resolved);
  registerReportTools(server, client);
  registerPassthroughTools(server, client);

  return server;
}
