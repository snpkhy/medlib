/** The MCP server, shared by the local stdio entry (index.ts) and the API Worker's /mcp route. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { ApiClient } from "./client";
import { INSTRUCTIONS, registerTools } from "./tools";

export { type ApiClient, ApiError } from "./client";

export function createServer(api: ApiClient): McpServer {
  const server = new McpServer(
    { name: "medlib-admin", version: "0.1.0" },
    { instructions: INSTRUCTIONS },
  );
  registerTools(server, api);
  return server;
}

/**
 * Answers one MCP request over Streamable HTTP, statelessly: a new server per request, JSON
 * answers instead of event streams, no sessions. Enough for tools that do one thing per call,
 * and nothing has to live between requests in a Worker.
 */
export async function handleMcpRequest(request: Request, api: ApiClient): Promise<Response> {
  const server = createServer(api);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
