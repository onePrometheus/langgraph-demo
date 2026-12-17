import {
  agent,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
} from "@agentclientprotocol/sdk";
import {
  AIMessageChunk,
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import {
  END,
  MemorySaver,
  MessagesValue,
  START,
  StateGraph,
  StateSchema,
  type GraphNode,
} from "@langchain/langgraph";
import { randomUUID } from "node:crypto";
import { Readable, Writable } from "node:stream";
import { createModel } from "../../config/llm";

const DEFAULT_AGENT_NAME = process.env.ACP_AGENT_NAME ?? "langgraph-acp-agent";
const DEFAULT_SYSTEM_PROMPT =
  process.env.ACP_SYSTEM_PROMPT ??
  "Tu es un assistant concis qui répond en français.";

const State = new StateSchema({
  messages: MessagesValue,
});

function createDefaultGraph(systemPrompt = DEFAULT_SYSTEM_PROMPT) {
  const model = createModel({ temperature: 0.4 });

  const callModel: GraphNode<typeof State> = async (state, config) => {
    const response = await model.invoke(
      [new SystemMessage(systemPrompt), ...state.messages],
      config,
    );
    return { messages: [response] };
  };

  // Chaque sessionId ACP est mappé à un thread_id LangGraph via MemorySaver.
  return new StateGraph(State)
    .addNode("model", callModel)
    .addEdge(START, "model")
    .addEdge("model", END)
    .compile({ checkpointer: new MemorySaver() });
}

export type AcpGraph = ReturnType<typeof createDefaultGraph>;

export function createAcpAgent(
  options: { name?: string; graph?: AcpGraph } = {},
) {
  const name = options.name ?? DEFAULT_AGENT_NAME;
  const graph = options.graph ?? createDefaultGraph();

  return agent({ name })
    .onRequest(methods.agent.initialize, () => ({
      protocolVersion: PROTOCOL_VERSION,
      agentInfo: { name, version: "1.0.0" },
      agentCapabilities: {},
    }))
    .onRequest(methods.agent.session.new, () => ({
      sessionId: randomUUID(),
    }))
    .onRequest(methods.agent.session.prompt, async ({ params, client, signal }) => {
      const userText = params.prompt
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("\n");

      const stream = await graph.stream(
        { messages: [new HumanMessage(userText)] },
        {
          configurable: { thread_id: params.sessionId },
          streamMode: "messages",
          signal,
        },
      );

      for await (const [token] of stream) {
        if (AIMessageChunk.isInstance(token) && token.text) {
          // Diffuse chaque token au client ACP via la notification standard `session/update`.
          await client.notify(methods.client.session.update, {
            sessionId: params.sessionId,
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: token.text },
            },
          });
        }
      }

      return { stopReason: "end_turn" };
    });
}

// Exécutable directement en stdio par un IDE compatible ACP ou par `index.ts`.
// En stdio, stdout est réservé aux messages JSON-RPC NDJSON (ne jamais utiliser console.log ici).
if (require.main === module) {
  const stream = ndJsonStream(
    Writable.toWeb(process.stdout) as WritableStream<Uint8Array>,
    Readable.toWeb(process.stdin) as ReadableStream<Uint8Array>,
  );
  const connection = createAcpAgent().connect(stream);
  connection.closed.catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
