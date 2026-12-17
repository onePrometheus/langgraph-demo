import { SystemMessage } from "@langchain/core/messages";
import {
  END,
  MessagesValue,
  START,
  StateGraph,
  StateSchema,
  type GraphNode,
} from "@langchain/langgraph";
import { z } from "zod";
import { createModel } from "../../config/llm";

const State = new StateSchema({
  messages: MessagesValue,
  systemPrompt: z.string().default(""),
});

const model = createModel();

const prepare: GraphNode<typeof State> = (_state, config) => {
  // config.writer émet des événements captés uniquement quand le mode "custom" est actif.
  config.writer?.("Préparation du contexte...");
  return {
    systemPrompt: "Réponds en français, de façon claire et concise.",
  };
};

const callModel: GraphNode<typeof State> = async (state, config) => {
  config.writer?.("Génération de la réponse...");

  // Passer config propage les callbacks de streaming pour que les tokens remontent en mode "messages".
  const response = await model.invoke(
    [new SystemMessage(state.systemPrompt), ...state.messages],
    config,
  );
  return { messages: [response] };
};

export const graph = new StateGraph(State)
  .addNode("prepare", prepare)
  .addNode("model", callModel)
  .addEdge(START, "prepare")
  .addEdge("prepare", "model")
  .addEdge("model", END)
  .compile();
