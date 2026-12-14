import { z } from "zod/v4";
import { errorMessage, errorResult } from "./helpers.js";
import type { MCPContext, MCPTool, ToolHandlerResult } from "./types.js";

interface ToolSpec<Input extends z.ZodObject> {
  name: string;
  description: string;
  input: Input;
  errorPrefix?: string;
  run: (
    ctx: MCPContext,
    args: z.output<Input>,
  ) => Promise<ToolHandlerResult> | ToolHandlerResult;
}

export function defineTool<Input extends z.ZodObject>({
  name,
  description,
  input,
  run,
  errorPrefix = "Error",
}: ToolSpec<Input>): MCPTool {
  // Publish the input side so fields with defaults remain optional for clients.
  const { properties, required } = z.toJSONSchema(input, {
    target: "draft-7",
    io: "input",
  });

  const fields: Record<string, object> = {};
  for (const [key, value] of Object.entries(properties ?? {})) {
    if (typeof value !== "object")
      throw new Error(`Unsupported input schema for ${name}.${key}`);
    fields[key] = value;
  }

  return {
    definition: {
      name,
      description,
      inputSchema: {
        type: "object",
        properties: fields,
        ...(required && { required }),
      },
    },
    async handler(ctx, args) {
      const parsed = input.safeParse(args ?? {});
      if (!parsed.success) {
        const details = parsed.error.issues.map(
          (issue) => `${issue.path.join(".") || "arguments"}: ${issue.message}`,
        );
        return errorResult(
          `Invalid arguments for ${name}: ${details.join(", ")}`,
        );
      }

      try {
        return await run(ctx, parsed.data);
      } catch (error) {
        return errorResult(`${errorPrefix}: ${errorMessage(error)}`);
      }
    },
  };
}
