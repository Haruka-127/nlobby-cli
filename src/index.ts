#!/usr/bin/env node

const args = process.argv.slice(2);
const explicitServe = args[0] === "serve" || args[0] === "mcp";
const legacyMcpMode = args.length === 0 && !process.stdin.isTTY;

async function main() {
  if (
    (explicitServe && !args.includes("--help") && !args.includes("-h")) ||
    legacyMcpMode
  ) {
    const { startMcpServer } = await import("./mcp/index.js");
    await startMcpServer(args.includes("--http"));
  } else {
    const { runCli } = await import("./cli/index.js");
    await runCli();
  }
}

main().catch((error) => {
  console.error("Fatal error:", error instanceof Error ? error.message : error);
  process.exit(1);
});
