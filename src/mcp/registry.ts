import type { MCPModule, MCPResource, MCPTool } from "./types.js";

export function createRegistry(modules: MCPModule[]) {
  const toolsByName = new Map<string, MCPTool>();
  const resourcesByUri = new Map<string, MCPResource>();

  for (const module of modules) {
    for (const tool of module.tools ?? []) {
      const { name } = tool.definition;
      if (toolsByName.has(name)) throw new Error(`Duplicate tool: ${name}`);
      toolsByName.set(name, tool);
    }

    for (const resource of module.resources ?? []) {
      const { uri } = resource;
      if (resourcesByUri.has(uri))
        throw new Error(`Duplicate resource: ${uri}`);
      resourcesByUri.set(uri, resource);
    }
  }

  return {
    tools: Array.from(toolsByName.values(), (tool) => tool.definition),
    resources: Array.from(
      resourcesByUri.values(),
      ({ uri, name, description, mimeType }) => ({
        uri,
        name,
        description,
        mimeType,
      }),
    ),
    getTool: (name: string) => toolsByName.get(name),
    getResource: (uri: string) => resourcesByUri.get(uri),
  };
}
