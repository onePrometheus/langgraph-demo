import {
  END,
  MemorySaver,
  MessagesValue,
  START,
  StateGraph,
  StateSchema,
  type GraphNode,
} from "@langchain/langgraph";
import { createModel } from "../../config/llm";

const State = new StateSchema({
  messages: MessagesValue,
});

const model = createModel();

const callModel: GraphNode<typeof State> = async (state) => {
  const response = await model.invoke(state.messages);
  return { messages: [response] };
};

// Checkpointer en mémoire (dev/démo uniquement — en prod, remplacer par PostgresSaver).
// Il sauvegarde le state à chaque étape, isolé par thread_id.
const checkpointer = new MemorySaver();

export const graph = new StateGraph(State)
  .addNode("model", callModel)
  .addEdge(START, "model")
  .addEdge("model", END)
  .compile({ checkpointer });
