import { AIMessageChunk, HumanMessage } from "@langchain/core/messages";
import { graph } from "./graph";

const DEFAULT_PROMPT =
  "Explique brièvement comment fonctionne le streaming dans LangGraph.";

async function main() {
  const prompt = process.argv.slice(2).join(" ") || DEFAULT_PROMPT;

  // Combiner plusieurs streamMode renvoie des tuples [mode, chunk] sur un seul flux :
  // - "custom"   : événements émis manuellement via config.writer
  // - "messages" : tokens LLM au fil de l'eau
  // - "updates"  : delta d'état à la fin de chaque nœud
  const stream = await graph.stream(
    { messages: [new HumanMessage(prompt)] },
    { streamMode: ["updates", "messages", "custom"] },
  );

  let streamingTokens = false;

  for await (const [mode, chunk] of stream) {
    if (mode === "custom") {
      if (streamingTokens) {
        process.stdout.write("\n");
        streamingTokens = false;
      }
      console.log(`[custom] ${chunk}`);
    } else if (mode === "messages") {
      const [token] = chunk;
      if (AIMessageChunk.isInstance(token) && token.text) {
        process.stdout.write(token.text);
        streamingTokens = true;
      }
    } else if (mode === "updates") {
      if (streamingTokens) {
        process.stdout.write("\n");
        streamingTokens = false;
      }
      const nodes = Object.keys(chunk).join(", ");
      console.log(`[update] nœud terminé : ${nodes}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
