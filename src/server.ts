import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { RipplingClient } from "./client.js";
import { loadConfig, type RipplingConfig } from "./config.js";
import { registerCompanyTools } from "./tools/company.js";
import { registerEmployeeTools } from "./tools/employees.js";
import { registerOrganizationTools } from "./tools/organization.js";
import { registerLeaveTools } from "./tools/leave.js";
import { registerGroupTools } from "./tools/groups.js";
import { registerActivityTools } from "./tools/activity.js";
import { registerPassthroughTools } from "./tools/passthrough.js";

export const SERVER_NAME = "rippling-mcp";
export const SERVER_VERSION = "0.2.0";

export function createServer(config?: RipplingConfig): McpServer {
  const resolved = config ?? loadConfig();
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  const client = new RipplingClient(resolved);

  registerCompanyTools(server, client, resolved);
  registerEmployeeTools(server, client, resolved);
  registerOrganizationTools(server, client);
  registerLeaveTools(server, client);
  registerGroupTools(server, client, resolved);
  registerActivityTools(server, client);
  registerPassthroughTools(server, client);

  return server;
}
