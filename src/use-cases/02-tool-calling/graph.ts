import { AIMessage } from "@langchain/core/messages";
import {
  END,
  MessagesValue,
  START,
  StateGraph,
  StateSchema,
  type GraphNode,
} from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { createModel } from "../../config/llm";
import { tools } from "./tools";

const State = new StateSchema({
  messages: MessagesValue,
});

// bindTools expose le schéma JSON des outils au modèle à chaque invocation.
const model = createModel().bindTools(tools);

const callModel: GraphNode<typeof State> = async (state) => {
  const response = await model.invoke(state.messages);
  return { messages: [response] };
};

// Route vers "tools" tant que le modèle demande des appels d'outils, sinon termine le graphe.
function shouldContinue(state: typeof State.State): "tools" | typeof END {
  const lastMessage = state.messages.at(-1);
  if (AIMessage.isInstance(lastMessage) && lastMessage.tool_calls?.length) {
    return "tools";
  }
  return END;
}

export const graph = new StateGraph(State)
  .addNode("model", callModel)
  .addNode("tools", new ToolNode(tools))
  .addEdge(START, "model")
  .addConditionalEdges("model", shouldContinue, ["tools", END])
  // Après exécution des outils, on repasse par le modèle pour formuler la réponse finale.
  .addEdge("tools", "model")
  .compile();
