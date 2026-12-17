import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { createAgent } from "langchain";
import { createModel } from "../../config/llm";
import { createMcpAdapter } from "./client";

const DEFAULT_PROMPT =
  "Vérifie le stock et le prix du clavier, puis convertis son prix en USD.";

async function main() {
  const prompt = process.argv.slice(2).join(" ") || DEFAULT_PROMPT;
  const mcp = createMcpAdapter();

  try {
    // Découverte dynamique des outils exposés par le serveur MCP (aucun outil codé en dur côté agent).
    const tools = await mcp.listTools();
    console.log(`Outils MCP découverts : ${tools.map((t) => t.name).join(", ")}\n`);

    const agent = createAgent({
      model: createModel(),
      tools,
      systemPrompt:
        "Tu es un assistant concis en français. Utilise les outils MCP disponibles pour répondre de façon factuelle.",
    });

    const result = await agent.invoke({
      messages: [new HumanMessage(prompt)],
    });

    for (const msg of result.messages) {
      if (AIMessage.isInstance(msg) && msg.tool_calls?.length) {
        for (const call of msg.tool_calls) {
          console.log(`[tool_call] ${call.name}(${JSON.stringify(call.args)})`);
        }
      } else if (ToolMessage.isInstance(msg)) {
        console.log(`[tool_result] ${msg.name} -> ${msg.text}`);
      }
    }

    console.log("\n" + result.messages.at(-1)?.content);
  } finally {
    // Ferme proprement le sous-processus stdio du serveur MCP.
    await mcp.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
