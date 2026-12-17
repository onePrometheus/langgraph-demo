import { MemorySaver } from "@langchain/langgraph";
import { createAgent, humanInTheLoopMiddleware } from "langchain";
import { createModel } from "../../config/llm";
import { tools } from "./tools";

// Checkpointer obligatoire : l'état est figé pendant l'attente d'une décision humaine.
const checkpointer = new MemorySaver();

export const agent = createAgent({
  model: createModel(),
  tools,
  checkpointer,
  systemPrompt:
    "Tu es un assistant concis. Ne prétends jamais qu'une action a été exécutée si un outil a été rejeté ou a renvoyé une erreur.",
  middleware: [
    humanInTheLoopMiddleware({
      interruptOn: {
        // Action sensible : pause avant exécution pour validation humaine.
        send_email: {
          allowedDecisions: ["approve", "edit", "reject"],
          description: "Validation requise avant l'envoi de l'email.",
        },
        // Lecture seule : auto-approuvée, aucune interruption.
        get_account_balance: false,
      },
    }),
  ],
});
