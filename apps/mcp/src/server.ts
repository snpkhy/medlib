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
  // Without sessions there is no stream to open (GET) or session to end (DELETE). Clients take
  // 405 as "no stream here"; anything else, such as an empty event stream, makes them reconnect
  // about once a second, and every reconnect is a Worker request.
  if (request.method !== "POST") {
    return Response.json(
      {
        jsonrpc: "2.0",
        error: { code: -32000, message: "Method not allowed: send JSON-RPC requests with POST" },
        id: null,
      },
      { status: 405, headers: { allow: "POST" } },
    );
  }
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
