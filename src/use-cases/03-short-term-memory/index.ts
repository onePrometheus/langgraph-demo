import { HumanMessage } from "@langchain/core/messages";
import { graph } from "./graph";

async function ask(threadId: string, prompt: string) {
  // thread_id identifie la conversation dans le checkpointer.
  const config = { configurable: { thread_id: threadId } };
  const result = await graph.invoke(
    { messages: [new HumanMessage(prompt)] },
    config,
  );

  const answer = result.messages.at(-1)?.content;
  console.log(`[${threadId} | ${result.messages.length} msgs] > ${prompt}`);
  console.log(`${answer}\n`);
}

async function main() {
  // Même thread_id : le graphe recharge automatiquement l'historique entre les invoke().
  await ask("session-1", "Salut, je m'appelle John et j'habite à Paris.");
  await ask("session-1", "Comment je m'appelle et où j'habite ?");

  // Autre thread_id : contexte totalement isolé.
  await ask("session-2", "Est-ce que tu connais mon prénom ?");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
