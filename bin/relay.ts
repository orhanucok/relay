#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync, readdirSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as readline from "node:readline";
import { runHealthCheck } from "../src/core/health.js";
import { getAllProviders, getApiKey, getHealth, getConfig, getPackageRoot } from "../src/providers/registry.js";

const args = process.argv.slice(2);
const command = args[0];

// Basic ANSI colors
const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  gray: "\x1b[90m"
};

function printUsage() {
  console.log(`${c.bold}Usage:${c.reset} relay <command>

${c.bold}Commands:${c.reset}
  init               One-click setup wizard: checks build, asks for API keys, gives install commands
  doctor             Diagnose issues: checks Node version, .env, build status, and API keys
  add-api <p> <key>  Save an API key for a provider into .env (key is never echoed)
  status             Show provider health and API key status
  check              Run a health ping on all providers
  agents             List available agent roles
  skills             List available skills
  help               Show this help

${c.bold}Providers:${c.reset} groq, gemini, openrouter, cerebras, deepseek, mistral`);
}

function cmdStatus() {
  const providers = getAllProviders();
  for (const [id, provider] of Object.entries(providers)) {
    const hasKey = !!getApiKey(id);
    const keyStatus = hasKey ? `${c.green}API key: OK${c.reset}` : `${c.red}API key: MISSING${c.reset}`;
    console.log(`\n[${c.bold}${provider.name}${c.reset}] ${keyStatus}`);
    for (const model of provider.models) {
      const key = `${id}:${model.id}`;
      const health = getHealth(key);
      const status = health?.status ?? "unknown";
      
      let statusStr: string = status;
      if (status === "green") statusStr = `${c.green}green${c.reset}`;
      if (status === "yellow") statusStr = `${c.yellow}yellow${c.reset}`;
      if (status === "red") statusStr = `${c.red}red${c.reset}`;
      if (status === "locked") statusStr = `${c.gray}locked${c.reset}`;
      
      console.log(`  ${model.id} — ${statusStr}`);
    }
  }
}

async function cmdCheck() {
  console.log(`${c.blue}Running health check...${c.reset}`);
  await runHealthCheck();
  cmdStatus();
}

function checkNodeVersion() {
  const version = process.versions.node;
  const major = parseInt(version.split('.')[0], 10);
  const minor = parseInt(version.split('.')[1], 10);
  const ok = major > 20 || (major === 20 && minor >= 12);
  
  if (ok) {
    console.log(`${c.green}✔ Node.js version OK${c.reset} (${version})`);
  } else {
    console.log(`${c.yellow}⚠ Node.js version ${version}${c.reset} (Relay recommends >=20.12.0 for best compatibility)`);
  }
}

function checkBuild() {
  const root = getPackageRoot();
  const distPath = join(root, "dist", "src", "index.js");
  if (existsSync(distPath)) {
    console.log(`${c.green}✔ Build found${c.reset} (dist/src/index.js)`);
    return true;
  } else {
    console.log(`${c.red}✖ Build missing${c.reset} (dist/src/index.js not found)`);
    console.log(`  ${c.gray}Run 'npm run build' to compile the TypeScript code.${c.reset}`);
    return false;
  }
}

function setupEnv() {
  const root = getPackageRoot();
  const envPath = join(root, ".env");
  const examplePath = join(root, ".env.example");

  if (!existsSync(envPath)) {
    if (existsSync(examplePath)) {
      copyFileSync(examplePath, envPath);
      console.log(`${c.green}✔ Created .env${c.reset} from .env.example`);
    } else {
      writeFileSync(envPath, "", "utf-8");
      console.log(`${c.green}✔ Created empty .env${c.reset}`);
    }
  } else {
    console.log(`${c.green}✔ .env exists${c.reset}`);
  }
}

function checkKeys(): boolean {
  const providers = getConfig().providers;
  let anyKey = false;
  
  console.log(`\n${c.bold}Provider key status:${c.reset}`);
  for (const [id, provider] of Object.entries(providers)) {
    const set = !!getApiKey(id);
    if (set) anyKey = true;
    
    if (set) {
      console.log(`  ${c.green}[set]${c.reset}     ${provider.apiKeyEnv} (${id})`);
    } else {
      console.log(`  ${c.red}[missing]${c.reset} ${provider.apiKeyEnv} (${id})`);
    }
  }
  return anyKey;
}

function cmdDoctor() {
  console.log(`\n${c.bold}=== Relay Diagnostic ===${c.reset}\n`);
  checkNodeVersion();
  checkBuild();
  setupEnv();
  checkKeys();
}

function saveApiKey(providerId: string, key: string) {
  const providers = getConfig().providers;
  const provider = providers[providerId];
  if (!provider) return;

  const root = getPackageRoot();
  const envPath = join(root, ".env");
  let content = existsSync(envPath) ? readFileSync(envPath, "utf-8") : "";

  const envVar = provider.apiKeyEnv;
  const line = `${envVar}=${key}`;
  const re = new RegExp(`^${envVar}=.*$`, "m");
  
  if (re.test(content)) {
    content = content.replace(re, line);
  } else {
    if (content.length && !content.endsWith("\n")) content += "\n";
    content += line + "\n";
  }
  writeFileSync(envPath, content, "utf-8");
}

function prompt(rl: readline.Interface, question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function cmdInit() {
  console.log(`\n${c.bold}=== Relay Setup Wizard ===${c.reset}\n`);
  
  checkNodeVersion();
  setupEnv();
  checkBuild();
  
  console.log(`\n${c.bold}Step 1: API Keys${c.reset}`);
  console.log(`${c.gray}Press Enter to skip any provider you don't want to use right now.${c.reset}\n`);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const providers = getConfig().providers;
  let keysAdded = 0;

  for (const [id, provider] of Object.entries(providers)) {
    const currentKey = getApiKey(id);
    if (currentKey) {
      console.log(`${c.green}✔${c.reset} ${provider.name} key is already set.`);
      continue;
    }

    const answer = await prompt(rl, `Enter API key for ${c.bold}${provider.name}${c.reset} (Enter to skip): `);
    const key = answer.trim();
    if (key) {
      saveApiKey(id, key);
      console.log(`${c.green}✔ Saved ${provider.name} key to .env${c.reset}\n`);
      keysAdded++;
    } else {
      console.log(`${c.gray}Skipped ${provider.name}${c.reset}`);
    }
  }

  const root = getPackageRoot();
  const indexJs = join(root, "dist", "src", "index.js");
  // Escape backslashes for JSON serialization in the prompt
  const escapedIndexJs = indexJs.replace(/\\/g, '\\\\');

  console.log(`\n${c.bold}=== Setup Complete! ===${c.reset}`);
  if (keysAdded === 0 && !checkKeys()) {
    console.log(`\n${c.yellow}⚠️ No API keys were configured. You will need to add at least one key later, or use Dry Run mode.${c.reset}`);
  }

  console.log(`\n${c.bold}Which AI Assistant are you using?${c.reset}`);
  console.log(`1) Claude Code`);
  console.log(`2) Cursor`);
  console.log(`3) MimoCode`);
  console.log(`4) CodeX`);
  console.log(`5) Antigravity (Gemini)`);
  
  const envAnswer = await prompt(rl, `Enter a number (1-5): `);
  rl.close();

  const choice = envAnswer.trim();

  if (choice === "1") {
    console.log(`\n${c.bold}To use Relay with Claude Code:${c.reset}`);
    console.log(`Copy the following text and paste it directly into Claude Code:`);
    console.log(`\n${c.gray}================================================================================${c.reset}`);
    console.log(`Hello Claude! I have installed the Relay MCP server.`);
    console.log(`Please run the following command in your terminal to add it to your configuration:`);
    console.log(`claude mcp add relay -- node "${escapedIndexJs}"`);
    console.log(``);
    console.log(`CRITICAL RULES FOR YOU:`);
    console.log(`1. Once connected, Relay provides MCP tools (delegate, delegate_parallel, etc.).`);
    console.log(`2. DO NOT try to execute bash commands (like 'claude relay status') to use these tools.`);
    console.log(`3. ALWAYS call them natively as standard MCP Tools from your toolset.`);
    console.log(`Reply with "Relay connected! Send me some tasks." once you are ready.`);
    console.log(`${c.gray}================================================================================${c.reset}\n`);
  } else if (choice === "2") {
    console.log(`\n${c.bold}To use Relay with Cursor:${c.reset}`);
    console.log(`Copy the following text and paste it directly into Cursor Chat / Composer:`);
    console.log(`\n${c.gray}================================================================================${c.reset}`);
    console.log(`Hello Cursor! I have installed the Relay MCP server.`);
    console.log(`Its entry command is: node "${escapedIndexJs}"`);
    console.log(`Its working directory is: ${root}`);
    console.log(``);
    console.log(`Please check if you have the capability to create or update the \`.cursor/mcp.json\` file in my workspace root to automatically register this MCP server.`);
    console.log(`If you cannot do it automatically, please give me exact, step-by-step instructions on how I can add it manually via Settings > MCP.`);
    console.log(`Once connected, remember to use the 'delegate' MCP tool for repetitive boilerplate tasks.`);
    console.log(`${c.gray}================================================================================${c.reset}\n`);
  } else if (choice === "3") {
    console.log(`\n${c.bold}To use Relay with MimoCode:${c.reset}`);
    console.log(`Copy the following text and paste it directly into MimoCode:`);
    console.log(`\n${c.gray}================================================================================${c.reset}`);
    console.log(`Hello MimoCode! I have installed the Relay MCP server.`);
    console.log(`Command: node "${escapedIndexJs}"`);
    console.log(``);
    console.log(`Please connect to this MCP server. If you need me to add it manually through your GUI, please provide the exact instructions.`);
    console.log(`Once connected, you will have access to the 'delegate' tool to assign tasks to free LLM workers.`);
    console.log(`${c.gray}================================================================================${c.reset}\n`);
  } else if (choice === "4") {
    console.log(`\n${c.bold}To use Relay with CodeX:${c.reset}`);
    console.log(`Copy the following text and paste it directly into CodeX:`);
    console.log(`\n${c.gray}================================================================================${c.reset}`);
    console.log(`Hello CodeX! I have installed the Relay MCP server.`);
    console.log(`Command: node "${escapedIndexJs}"`);
    console.log(``);
    console.log(`Please configure your environment to use this MCP server. Give me manual instructions if necessary.`);
    console.log(`Once connected, use the 'delegate' tool for routine coding tasks.`);
    console.log(`${c.gray}================================================================================${c.reset}\n`);
  } else if (choice === "5") {
    console.log(`\n${c.bold}To use Relay with Antigravity (Gemini):${c.reset}`);
    console.log(`Copy the following text and paste it directly into your Antigravity chat:`);
    console.log(`\n${c.gray}================================================================================${c.reset}`);
    console.log(`Hello Antigravity! I have installed the Relay MCP server.`);
    console.log(`Please use your 'write_to_file' tool to add this server to your \`mcp_config.json\` file.`);
    console.log(`Server Name: relay`);
    console.log(`Command: node`);
    console.log(`Args: ["${escapedIndexJs}"]`);
    console.log(``);
    console.log(`Once connected, use the 'delegate' MCP tool to assign tasks to free LLMs when doing grunt work.`);
    console.log(`Reply with "Relay connected!" when you are done.`);
    console.log(`${c.gray}================================================================================${c.reset}\n`);
  } else {
    console.log(`\n${c.bold}To connect Relay manually:${c.reset}`);
    console.log(`Add a standard stdio MCP server with this command:`);
    console.log(`\n  ${c.blue}node "${indexJs}"${c.reset}\n`);
  }
}

function cmdAddApi() {
  const providerId = args[1];
  const key = args[2];
  
  const providers = getConfig().providers;
  
  if (providerId === "--help" || providerId === "-h") {
    console.log(`Usage: relay add-api <provider> <key>`);
    console.log(`Known providers: ${Object.keys(providers).join(", ")}`);
    process.exit(0);
  }
  
  const provider = providers[providerId];

  if (!providerId || !provider) {
    console.error(`${c.red}Error: Unknown or missing provider '${providerId}'${c.reset}`);
    console.error(`Usage: relay add-api <provider> <key>`);
    console.error(`Known providers: ${Object.keys(providers).join(", ")}`);
    process.exit(1);
  }
  if (!key) {
    console.error(`${c.red}Error: Missing key.${c.reset} Usage: relay add-api <provider> <key>`);
    process.exit(1);
  }

  saveApiKey(providerId, key);
  console.log(`${c.green}✔ Saved ${provider.apiKeyEnv} to .env for provider "${providerId}".${c.reset}`);
}

function listMarkdownDir(dir: string, label: string) {
  const root = getPackageRoot();
  const full = join(root, dir);
  if (!existsSync(full)) {
    console.log(`No ${label} directory found at ${dir}/`);
    return;
  }
  const files = readdirSync(full).filter((f) => f.endsWith(".md")).sort();
  if (files.length === 0) {
    console.log(`No ${label} found in ${dir}/`);
    return;
  }
  console.log(`${c.bold}Available ${label}:${c.reset}`);
  for (const f of files) {
    const first = readFileSync(join(full, f), "utf-8").split("\n")[0].trim();
    console.log(`  ${c.blue}${f.replace(/\.md$/, "")}${c.reset} — ${first.slice(0, 80)}`);
  }
}

async function main() {
  if (args.includes("--help") || args.includes("-h")) {
    printUsage();
    return;
  }
  
  switch (command) {
    case "init":
    case "setup": // keeping setup as an alias for init
      await cmdInit();
      break;
    case "doctor":
      cmdDoctor();
      break;
    case "add-api":
      cmdAddApi();
      break;
    case "status":
      cmdStatus();
      break;
    case "check":
      await cmdCheck();
      break;
    case "agents":
      listMarkdownDir("agents", "agent roles");
      break;
    case "skills":
      listMarkdownDir("skills", "skills");
      break;
    case "help":
    case undefined:
      printUsage();
      break;
    default:
      console.error(`${c.red}Unknown command: ${command}${c.reset}`);
      // Find similar command
      const known = ["init", "setup", "doctor", "add-api", "status", "check", "agents", "skills", "help"];
      const matches = known.filter(k => k.startsWith(command) || command.startsWith(k) || k.includes(command));
      if (matches.length > 0) {
        console.error(`Did you mean: ${matches.join(", ")}?`);
      }
      console.log("");
      printUsage();
      process.exit(1);
  }
}

main();
