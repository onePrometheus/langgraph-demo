import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { agent, WORKSPACE_DIR } from "./agent";

const DEFAULT_PROMPT =
  "Liste les fichiers disponibles dans '/', lis leur contenu, puis écris un résumé court dans /resume.md.";

async function main() {
  const prompt = process.argv.slice(2).join(" ") || DEFAULT_PROMPT;
  console.log(`Workspace isolé : ${WORKSPACE_DIR}\n`);

  const result = await agent.invoke({
    messages: [new HumanMessage(prompt)],
  });

  for (const msg of result.messages) {
    if (AIMessage.isInstance(msg) && msg.tool_calls?.length) {
      for (const call of msg.tool_calls) {
        console.log(`[tool_call] ${call.name}(${JSON.stringify(call.args)})`);
      }
    } else if (ToolMessage.isInstance(msg)) {
      const preview = msg.text.replace(/\s+/g, " ").slice(0, 120);
      console.log(`[tool_result] ${msg.name} -> ${preview}`);
    }
  }

  console.log("\n" + result.messages.at(-1)?.content);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
