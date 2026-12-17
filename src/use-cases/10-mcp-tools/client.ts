import { MCPAdapter } from "@langchain/mcp-adapters";
import path from "node:path";

const TSX_BIN = path.resolve(process.cwd(), "node_modules/.bin/tsx");
const SERVER_ENTRY = path.resolve(__dirname, "mcp-server.ts");

// Configure un client MCP multi-serveurs. Ici on lance le serveur local en sous-processus stdio,
// mais un serveur distant HTTP/SSE s'ajoute dans le même objet `servers`.
export function createMcpAdapter() {
  return new MCPAdapter({
    servers: {
      catalog: {
        transport: "stdio",
        command: TSX_BIN,
        args: [SERVER_ENTRY],
      },
    },
  });
}
