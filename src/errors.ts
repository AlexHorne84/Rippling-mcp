const SECRET_KEY_PATTERN = /auth|token|key|secret|cookie|bearer/i;

export function sanitizeErrorBody(raw: string | undefined): string | undefined {
  if (!raw) return raw;
  try {
    const parsed = JSON.parse(raw);
    return JSON.stringify(redact(parsed));
  } catch {
    return raw.replace(/(authorization|bearer|api[-_]?key|token)\s*[:=]\s*\S+/gi, "$1: [redacted]");
  }
}

function redact(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(redact);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SECRET_KEY_PATTERN.test(k) ? "[redacted]" : redact(v);
  }
  return out;
}

export class RipplingApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly endpoint: string,
    public readonly detail?: string
  ) {
    super(message);
    this.name = "RipplingApiError";
  }

  toToolResult(): { content: Array<{ type: "text"; text: string }>; isError: true } {
    const parts: string[] = [`Error: ${this.message}`];
    const cleanDetail = sanitizeErrorBody(this.detail);
    if (cleanDetail) parts.push(`Detail: ${cleanDetail}`);
    parts.push(`Endpoint: ${this.endpoint}`);
    parts.push(`Status: ${this.statusCode}`);

    switch (this.statusCode) {
      case 401:
        parts.push("Hint: RIPPLING_API_TOKEN is missing, expired, or invalid.");
        break;
      case 403:
        parts.push(
          "Hint: Your token lacks the required scope for this endpoint. Update token scopes in Rippling."
        );
        break;
      case 404:
        parts.push("Hint: Resource not found. Verify the ID is correct and visible to your token.");
        break;
      case 429:
        parts.push("Hint: Rate limit exceeded. Wait and retry.");
        break;
    }

    return {
      content: [{ type: "text", text: parts.join("\n") }],
      isError: true,
    };
  }
}

export class AllowlistDeniedError extends Error {
  constructor(public readonly kind: "department" | "group", public readonly id: string) {
    super(`Allowlist denied: ${kind} ${id} is not in the configured allowlist.`);
    this.name = "AllowlistDeniedError";
  }

  toToolResult(): { content: Array<{ type: "text"; text: string }>; isError: true } {
    return {
      content: [
        {
          type: "text",
          text: `${this.message}\nHint: Edit rippling-config.json to add this ${this.kind} ID, or remove the allowlist field to allow all.`,
        },
      ],
      isError: true,
    };
  }
}

export class ConfirmRequiredError extends Error {
  constructor(public readonly toolName: string) {
    super(`Destructive operation ${toolName} requires { confirm: true }.`);
    this.name = "ConfirmRequiredError";
  }

  toToolResult(): { content: Array<{ type: "text"; text: string }>; isError: true } {
    return {
      content: [
        {
          type: "text",
          text: `${this.message}\nThis is a safety check. Re-call the tool with confirm: true if you intend to proceed.`,
        },
      ],
      isError: true,
    };
  }
}
