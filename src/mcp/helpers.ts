import type { ToolHandlerResult } from "./types.js";

export function textResult(text: string): ToolHandlerResult {
  return { content: [{ type: "text", text }] };
}

export function jsonResult(data: unknown): ToolHandlerResult {
  return textResult(JSON.stringify(data, null, 2));
}

export function errorResult(text: string): ToolHandlerResult {
  return { ...textResult(text), isError: true };
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}
