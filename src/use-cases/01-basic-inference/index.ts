import { HumanMessage } from "@langchain/core/messages";
import { graph } from "./graph";

const DEFAULT_PROMPT =
  "Explique en 3 phrases quels sont les risques liés à l'obscolescence des algorithmes de chiffrement moderne et la nécessite de passer aux algorithmes post-quantiques.";

async function main() {
  const prompt = process.argv.slice(2).join(" ") || DEFAULT_PROMPT;

  const result = await graph.invoke({
    messages: [new HumanMessage(prompt)],
  });

  const lastMessage = result.messages.at(-1);
  console.log(lastMessage?.content);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
