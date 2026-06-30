import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverPath = join(__dirname, "..", "dist", "src", "index.js");

const p = spawn("node", [serverPath], { stdio: ["pipe", "pipe", "pipe"] });

let out = "";
p.stdout.on("data", (d) => { out += d.toString(); });
p.stderr.on("data", (d) => { process.stderr.write(d); });

const initReq = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "test", version: "0.1" },
  },
});

p.stdin.write(initReq + "\n");

setTimeout(() => {
  const listReq = JSON.stringify({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {},
  });
  p.stdin.write(listReq + "\n");
}, 1000);

setTimeout(() => {
  p.stdin.end();
  console.log("=== Server output ===");
  const lines = out.split("\n").filter(Boolean);
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      if (parsed.id === 1) {
        console.log("Initialize response:", JSON.stringify(parsed.result?.serverInfo, null, 2));
      }
      if (parsed.id === 2) {
        const tools = parsed.result?.tools || [];
        console.log(`Tools found: ${tools.length}`);
        for (const t of tools) {
          console.log(`  - ${t.name}: ${t.description?.substring(0, 60)}...`);
        }
      }
    } catch {}
  }
  process.exit(0);
}, 3000);
