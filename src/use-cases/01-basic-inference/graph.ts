import {
  END,
  MessagesValue,
  START,
  StateGraph,
  StateSchema,
  type GraphNode,
} from "@langchain/langgraph";
import { createModel } from "../../config/llm";

// MessagesValue embarque le reducer d'historique : chaque mise à jour est ajoutée au lieu d'écraser l'existant.
const State = new StateSchema({
  messages: MessagesValue,
});

const model = createModel();

const callModel: GraphNode<typeof State> = async (state) => {
  const response = await model.invoke(state.messages);
  // Un nœud retourne uniquement le delta à fusionner dans le state.
  return { messages: [response] };
};

export const graph = new StateGraph(State)
  .addNode("model", callModel)
  .addEdge(START, "model")
  .addEdge("model", END)
  .compile();
