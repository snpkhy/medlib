/**
 * MCP server over stdio: lets Claude read and edit the study content through the admin API.
 * stdout carries the protocol, so anything else goes to stderr.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createClient } from "./client";
import { parseConfig } from "./config";
import { createServer } from "./server";

try {
  const config = parseConfig(process.env);
  await createServer(createClient(config)).connect(new StdioServerTransport());
  console.error(`medlib-admin MCP server: ${config.apiUrl}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
