import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

async function main() {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["C:/Users/Ghost/Desktop/relay/dist/src/index.js"]
  });

  const client = new Client({
    name: "test-client",
    version: "1.0.0"
  }, {
    capabilities: {}
  });

  await client.connect(transport);
  
  const tools = await client.listTools();
  console.log("Tools returned:", JSON.stringify(tools, null, 2));
  
  process.exit(0);
}

main().catch(console.error);
