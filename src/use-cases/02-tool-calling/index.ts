import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { graph } from "./graph";

const DEFAULT_PROMPT =
  "Quelle météo fait-il à Lyon et combien font 42 multiplié par 17 ?";

async function main() {
  const prompt = process.argv.slice(2).join(" ") || DEFAULT_PROMPT;

  const result = await graph.invoke({
    messages: [new HumanMessage(prompt)],
  });

  for (const message of result.messages) {
    if (AIMessage.isInstance(message) && message.tool_calls?.length) {
      for (const call of message.tool_calls) {
        console.log(`[tool_call] ${call.name}(${JSON.stringify(call.args)})`);
      }
    } else if (ToolMessage.isInstance(message)) {
      console.log(`[tool_result] ${message.name} -> ${message.content}`);
    }
  }

  console.log("\n" + result.messages.at(-1)?.content);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
