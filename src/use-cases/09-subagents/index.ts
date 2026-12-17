import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { agent } from "./agent";

const DEFAULT_PROMPT =
  "Explique le rôle de LangGraph et d'Ollama, puis compare le coût mensuel local vs cloud pour 50000 requêtes par mois.";

async function main() {
  const prompt = process.argv.slice(2).join(" ") || DEFAULT_PROMPT;

  const result = await agent.invoke({
    messages: [new HumanMessage(prompt)],
  });

  // Le contexte de l'orchestrateur ne contient que les appels `task` et les rapports finaux
  // (les appels d'outils internes des sous-agents restent isolés dans leur propre contexte).
  for (const msg of result.messages) {
    if (AIMessage.isInstance(msg) && msg.tool_calls?.length) {
      for (const call of msg.tool_calls) {
        const target = call.args.subagent_type ?? call.name;
        const instruction = call.args.description ?? JSON.stringify(call.args);
        console.log(`[delegate -> ${target}] ${instruction}`);
      }
    } else if (ToolMessage.isInstance(msg)) {
      const preview = msg.text.replace(/\s+/g, " ").slice(0, 160);
      console.log(`[report <- ${msg.name}] ${preview}\n`);
    }
  }

  console.log("--- Synthèse orchestrateur ---\n" + result.messages.at(-1)?.content);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
