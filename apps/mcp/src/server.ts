import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ApiClient } from "./client";
import { INSTRUCTIONS, registerTools } from "./tools";

export function createServer(api: ApiClient): McpServer {
  const server = new McpServer(
    { name: "medlib-admin", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  registerTools(server, api);
  return server;
}
