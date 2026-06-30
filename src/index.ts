import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { delegateSchema, handleDelegate } from "./tools/delegate.js";
import { delegateParallelSchema, handleDelegateParallel } from "./tools/delegate_parallel.js";
import { delegateChainSchema, handleDelegateChain } from "./tools/delegate_chain.js";
import { handleListModels } from "./tools/list_models.js";
import { handleStatus } from "./tools/status.js";
import { startHealthChecks, stopHealthChecks } from "./core/health.js";
import { loadConfig } from "./providers/registry.js";

const server = new McpServer({
  name: "relay",
  version: "0.1.0",
});

server.tool(
  "delegate",
  "Delegate a task to a free LLM worker. Use for boilerplate, first drafts, tests, format conversion, mechanical refactors. Claude reviews the output.",
  delegateSchema,
  handleDelegate
);

server.tool(
  "delegate_parallel",
  "Delegate several INDEPENDENT tasks at once; they run concurrently on free workers. Use when subtasks don't depend on each other. Returns all results for Claude to review.",
  delegateParallelSchema,
  handleDelegateParallel
);

server.tool(
  "delegate_chain",
  "Delegate a sequence of DEPENDENT steps; each step receives the previous step's output as context. Use for pipelines (e.g. draft -> refine -> document). Returns every step for Claude to review.",
  delegateChainSchema,
  handleDelegateChain
);

server.tool(
  "list_models",
  "List available models with health status and power scores",
  {},
  handleListModels
);

server.tool(
  "status",
  "Show relay health table (status lights, power, latency) and session summary",
  {},
  handleStatus
);

function shutdown() {
  stopHealthChecks();
  process.exit(0);
}

async function main() {
  const config = loadConfig();
  await startHealthChecks(config.health.pingIntervalMs);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // SIGINT works on all platforms. SIGTERM is Unix-only but harmless to
  // register on Windows (it simply never fires).
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Relay failed to start:", err);
  process.exit(1);
});
