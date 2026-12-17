import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import {
  END,
  START,
  StateGraph,
  StateSchema,
  type GraphNode,
} from "@langchain/langgraph";
import { z } from "zod";
import { createModel } from "../../config/llm";

export const TicketAnalysisSchema = z.object({
  category: z
    .enum(["billing", "bug", "feature", "other"])
    .describe("Catégorie principale de la demande."),
  priority: z
    .enum(["low", "medium", "high"])
    .describe("Niveau d'urgence estimé."),
  summary: z.string().describe("Résumé en une phrase."),
  actionItems: z
    .array(z.string())
    .describe("Actions concrètes recommandées pour traiter la demande."),
});

export type TicketAnalysis = z.infer<typeof TicketAnalysisSchema>;

// State orienté métier (champs Zod typés) plutôt qu'historique de messages.
const State = new StateSchema({
  input: z.string(),
  analysis: TicketAnalysisSchema.nullable().default(null),
});

// Avec ChatOllama, withStructuredOutput utilise par défaut le mode "jsonSchema" natif d'Ollama :
// la génération est contrainte au schéma JSON puis validée par Zod.
const structuredModel = createModel().withStructuredOutput(TicketAnalysisSchema);

const analyze: GraphNode<typeof State> = async (state) => {
  const analysis = await structuredModel.invoke([
    new SystemMessage(
      "Analyse la demande utilisateur et extrais les informations structurées en français.",
    ),
    new HumanMessage(state.input),
  ]);
  return { analysis };
};

export const graph = new StateGraph(State)
  .addNode("analyze", analyze)
  .addEdge(START, "analyze")
  .addEdge("analyze", END)
  .compile();
