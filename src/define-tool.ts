import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z, type ZodRawShape } from "zod";
import { audit } from "./audit.js";
import {
  AllowlistDeniedError,
  ConfirmRequiredError,
  RipplingApiError,
} from "./errors.js";
import { withUntrustedNote } from "./guards.js";

export interface DefineToolOptions<Shape extends ZodRawShape> {
  name: string;
  description: string;
  schema: Shape;
  argSummary?: (args: z.infer<z.ZodObject<Shape>>) => Record<string, string | number | boolean>;
  handler: (args: z.infer<z.ZodObject<Shape>>) => Promise<unknown> | unknown;
}

export function defineTool<Shape extends ZodRawShape>(
  server: McpServer,
  opts: DefineToolOptions<Shape>
): void {
  const cb = async (raw: unknown) => {
    const args = raw as z.infer<z.ZodObject<Shape>>;
    const summary = opts.argSummary ? safeSummary(opts.argSummary, args) : undefined;
    const start = Date.now();
    try {
      const payload = await opts.handler(args);
      audit({
        tool: opts.name,
        result: "ok",
        latencyMs: Date.now() - start,
        argSummary: summary,
      });
      return withUntrustedNote(payload);
    } catch (err) {
      const latency = Date.now() - start;
      if (err instanceof AllowlistDeniedError) {
        audit({
          tool: opts.name,
          result: "denied",
          latencyMs: latency,
          argSummary: summary,
          reason: "allowlist",
        });
        return err.toToolResult();
      }
      if (err instanceof ConfirmRequiredError) {
        audit({
          tool: opts.name,
          result: "denied",
          latencyMs: latency,
          argSummary: summary,
          reason: "confirm",
        });
        return err.toToolResult();
      }
      if (err instanceof RipplingApiError) {
        audit({
          tool: opts.name,
          result: "error",
          latencyMs: latency,
          argSummary: summary,
          reason: `http_${err.statusCode}`,
        });
        return err.toToolResult();
      }
      audit({
        tool: opts.name,
        result: "error",
        latencyMs: latency,
        argSummary: summary,
        reason: "unexpected",
      });
      const message = err instanceof Error ? err.message : String(err);
      return {
        content: [{ type: "text", text: `Unexpected error: ${message}` }],
        isError: true,
      };
    }
  };
  // SDK has overload ambiguity between description-string and annotations; cast at the boundary.
  (server.tool as unknown as (
    name: string,
    description: string,
    schema: Shape,
    cb: (raw: unknown) => Promise<unknown>
  ) => void)(opts.name, opts.description, opts.schema, cb);
}

function safeSummary<T>(
  fn: (args: T) => Record<string, string | number | boolean>,
  args: T
): Record<string, string | number | boolean> | undefined {
  try {
    return fn(args);
  } catch {
    return undefined;
  }
}
