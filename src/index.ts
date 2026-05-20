import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";
import { ConfigError } from "./config.js";

async function main(): Promise<void> {
  let server;
  try {
    server = createServer();
  } catch (err) {
    if (err instanceof ConfigError) {
      process.stderr.write(`[rippling-mcp] config error: ${err.message}\n`);
      process.exit(2);
    }
    throw err;
  }
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`[rippling-mcp] fatal: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
