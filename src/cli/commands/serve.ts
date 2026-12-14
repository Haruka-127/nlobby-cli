import { Command } from "commander";

export function buildServeCommand(): Command {
  const serve = new Command("serve")
    .alias("mcp")
    .description("Start the MCP server (stdio by default)")
    .option("--http", "Serve Streamable HTTP at /mcp")
    .action(async (opts: { http?: boolean }) => {
      const { startMcpServer } = await import("../../mcp/index.js");
      await startMcpServer(opts.http);
    });

  return serve;
}
