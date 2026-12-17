import {
  client,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type ActiveSession,
} from "@agentclientprotocol/sdk";
import { spawn } from "node:child_process";
import path from "node:path";
import { Readable, Writable } from "node:stream";

const TSX_BIN = path.resolve(process.cwd(), "node_modules/.bin/tsx");
const AGENT_ENTRY = path.resolve(__dirname, "acp-agent.ts");
const DEFAULT_TURNS = 4;

interface PeerAgent {
  name: string;
  session: ActiveSession;
  close: () => void;
}

// Lance un processus agent ACP indépendant en stdio, fait le handshake et ouvre sa session.
async function spawnAcpAgent(
  name: string,
  systemPrompt: string,
): Promise<PeerAgent> {
  const child = spawn(TSX_BIN, [AGENT_ENTRY], {
    stdio: ["pipe", "pipe", "inherit"],
    env: {
      ...process.env,
      ACP_AGENT_NAME: name,
      ACP_SYSTEM_PROMPT: systemPrompt,
    },
  });

  const stream = ndJsonStream(
    Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
    Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
  );

  const connection = client({ name: `client-for-${name}` }).connect(stream);

  const init = await connection.agent.request(methods.agent.initialize, {
    protocolVersion: PROTOCOL_VERSION,
    clientInfo: { name: "demo-acp-bridge", version: "1.0.0" },
    clientCapabilities: {},
  });

  const session = await connection.agent.buildSession(process.cwd()).start();
  console.log(
    `[ACP] ${init.agentInfo?.name ?? name} prêt (protocol v${init.protocolVersion}, session ${session.sessionId.slice(0, 8)})`,
  );

  return {
    name,
    session,
    close: () => {
      session.dispose();
      connection.close();
      child.kill();
    },
  };
}

// Envoie un prompt sur la session ACP d'un agent, streame ses tokens et retourne sa réponse complète.
async function speak(peer: PeerAgent, prompt: string): Promise<string> {
  process.stdout.write(`\n[${peer.name}] `);
  const turnDone = peer.session.prompt(prompt);
  turnDone.catch(() => {});

  let reply = "";
  while (true) {
    const msg = await peer.session.nextUpdate();
    if (msg.kind === "stop") {
      process.stdout.write("\n");
      break;
    }
    if (
      msg.update.sessionUpdate === "agent_message_chunk" &&
      msg.update.content.type === "text"
    ) {
      reply += msg.update.content.text;
      process.stdout.write(msg.update.content.text);
    }
  }

  await turnDone;
  return reply.trim();
}

async function main() {
  const turns = Math.max(2, Number(process.argv[2]) || DEFAULT_TURNS);
  const peers: PeerAgent[] = [];

  try {
    peers.push(
      await spawnAcpAgent(
        "Alice",
        "Tu es Alice, développeuse backend (Go, Postgres). Tu rencontres Bob à une conférence tech. Réponds en français, de façon naturelle en 2 phrases maximum.",
      ),
      await spawnAcpAgent(
        "Bob",
        "Tu es Bob, ingénieur IA (LangGraph, modèles locaux Ollama). Tu rencontres Alice à une conférence tech. Réponds en français, de façon naturelle en 2 phrases maximum.",
      ),
    );

    let message =
      "Tu viens de croiser Bob devant le stand café. Présente-toi brièvement et pose-lui une question.";

    // Le client ACP fait le pont : la réponse d'un agent devient le prompt du tour suivant pour l'autre.
    for (let turn = 0; turn < turns; turn++) {
      const current = peers[turn % 2];
      message = await speak(current, message);
    }
  } finally {
    for (const peer of peers) peer.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
