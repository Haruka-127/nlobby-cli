import { Command } from "commander";

export function buildServeCommand(): Command {
  const serve = new Command("serve")
    .alias("mcp")
    .description("Start the MCP server (stdio transport)")
    .action(async () => {
      const { startMcpServer } = await import("../../mcp/index.js");
      await startMcpServer();
    });

  return serve;
}
