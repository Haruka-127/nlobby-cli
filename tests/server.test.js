import { jest } from "@jest/globals";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { createRegistry } from "../src/mcp/registry.js";
import { createMcpServer } from "../src/mcp/server.js";

let api, client;

beforeEach(async () => {
  api = {
    getNews: jest.fn(async () => []),
    getScheduleByDate: jest.fn(async () => []),
    markNewsAsRead: jest.fn(),
    getSchoolingDetail: jest.fn(),
    getDesignatedSchool: jest.fn(),
  };
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const server = createMcpServer({ api });
  client = new Client({ name: "test", version: "1" }, { capabilities: {} });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
});

afterEach(async () => client.close());

test("lists input schemas and serves resources over the MCP transport", async () => {
  const { tools } = await client.listTools();
  const schema = (name) => tools.find((t) => t.name === name).inputSchema;
  expect(schema("get_news").properties.limit).toMatchObject({
    type: "number",
    minimum: 1,
    default: 10,
  });
  expect(schema("get_news_detail").required).toEqual(["newsId"]);
  expect((await client.listResources()).resources).toHaveLength(5);
  expect((await client.listPrompts()).prompts).toEqual([]);
  const uri = "nlobby://news";
  expect((await client.readResource({ uri })).contents).toEqual([
    { uri, mimeType: "application/json", text: "[]" },
  ]);
  const result = await client.callTool({
    name: "get_schedule",
    arguments: { date: "2026-12-01" },
  });
  expect(result.content).toEqual([{ type: "text", text: "[]" }]);
  expect(api.getScheduleByDate).toHaveBeenCalledWith("2026-12-01");
});

test.each([
  ["get_news", { limit: 0 }, "limit"],
  ["get_news", { tab: "other" }, "tab"],
  ["get_schedule", { date: 42 }, "date"],
  ["get_schooling_detail", {}, "entry_id"],
  ["mark_news_as_read", { ids: ["5", 6] }, "ids.1"],
  ["get_designated_school", { school_types: ["wrong"] }, "school_types.0"],
])("%s validates %j before calling the API", async (name, args, field) => {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).toBe(true);
  expect(result.content[0].text).toContain(field);
  for (const fn of Object.values(api)) expect(fn).not.toHaveBeenCalled();
});

test("execution failures return tool errors with the original message", async () => {
  api.getScheduleByDate.mockRejectedValue(new Error("unavailable"));
  const result = await client.callTool({ name: "get_schedule" });
  expect(result).toMatchObject({
    isError: true,
    content: [{ type: "text", text: "Error: unavailable" }],
  });
});

test("unknown identifiers and failed resource reads remain protocol errors", async () => {
  await expect(client.callTool({ name: "unknown" })).rejects.toMatchObject({
    code: ErrorCode.MethodNotFound,
  });
  await expect(
    client.readResource({ uri: "nlobby://unknown" }),
  ).rejects.toMatchObject({ code: ErrorCode.InvalidRequest });
  api.getNews.mockRejectedValue(new Error("unavailable"));
  await expect(
    client.readResource({ uri: "nlobby://news" }),
  ).rejects.toMatchObject({ code: ErrorCode.InternalError });
});

test("duplicate registrations are rejected", () => {
  const tool = { definition: { name: "a" } };
  const resource = { uri: "nlobby://duplicate" };
  expect(() => createRegistry([{ tools: [tool] }, { tools: [tool] }])).toThrow(
    "Duplicate tool: a",
  );
  expect(() => createRegistry([{ resources: [resource, resource] }])).toThrow(
    "Duplicate resource: nlobby://duplicate",
  );
});
