import { createSubAgentMiddleware } from "deepagents";
import { createAgent } from "langchain";
import { createModel } from "../../config/llm";
import { subagents } from "./subagents";

const model = createModel();

// L'orchestrateur n'a aucun outil métier direct : il délègue via l'outil `task`
// aux sous-agents spécialisés, qui lui renvoient uniquement leur rapport final.
export const agent = createAgent({
  model,
  systemPrompt:
    "Tu es un orchestrateur concis en français. Délègue les recherches techniques à `tech-researcher` et les estimations de coûts à `cost-estimator` via l'outil `task`, puis synthétise leurs rapports.",
  middleware: [
    createSubAgentMiddleware({
      defaultModel: model,
      // Désactive le sous-agent générique pour forcer le routage vers nos spécialistes.
      generalPurposeAgent: false,
      subagents,
    }),
  ],
});
