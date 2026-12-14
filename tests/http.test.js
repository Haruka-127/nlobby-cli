import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createHttpServer } from "../src/mcp/http.js";

const auth = { Authorization: "Bearer local-test-token" };
let server, url;

beforeAll(async () => {
  server = createHttpServer(
    { api: { getNews: async () => [] } },
    "local-test-token",
    "https://client.example",
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  url = new URL(`http://127.0.0.1:${server.address().port}/mcp`);
});

afterAll(async () => {
  server.close();
  server.closeAllConnections();
  await once(server, "close");
});

test("HTTP requires a token, restricts the origin and supports CORS preflight", async () => {
  expect(() => createHttpServer({}, undefined)).toThrow("NLOBBY_MCP_TOKEN");
  expect((await fetch(url, { method: "POST" })).status).toBe(401);
  expect(
    (
      await fetch(url, {
        method: "POST",
        headers: { ...auth, Origin: "https://other.example" },
      })
    ).status,
  ).toBe(403);
  const preflight = await fetch(url, {
    method: "OPTIONS",
    headers: { Origin: "https://client.example" },
  });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("access-control-allow-origin")).toBe(
    "https://client.example",
  );
  expect((await fetch(url, { headers: auth })).status).toBe(405);
});

test("Streamable HTTP supports initialize, list, read and call across requests", async () => {
  const client = new Client(
    { name: "http-test", version: "1" },
    { capabilities: {} },
  );
  try {
    await client.connect(
      new StreamableHTTPClientTransport(url, {
        requestInit: { headers: auth },
      }),
    );
    expect((await client.listTools()).tools).toHaveLength(34);
    expect((await client.listResources()).resources).toHaveLength(5);
    const news = await client.readResource({ uri: "nlobby://news" });
    expect(news.contents[0].text).toBe("[]");
    const result = await client.callTool({ name: "get_news" });
    expect(result.content[0].text).toBe("[]");
  } finally {
    await client.close();
  }
});
