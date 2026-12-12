import { describe, expect, it } from "vitest";
import type { ApiClient } from "../src/client";
import { handleMcpRequest } from "../src/server";

const api = {} as ApiClient;

describe("handleMcpRequest", () => {
  // An empty event stream on GET makes clients reconnect about once a second.
  it.each(["GET", "DELETE"])(
    "answers %s with 405, so clients do not wait for a stream",
    async (method) => {
      const res = await handleMcpRequest(new Request("https://api.test/mcp", { method }), api);
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST");
      expect(await res.json()).toMatchObject({ jsonrpc: "2.0", error: { code: -32000 } });
    },
  );
});
