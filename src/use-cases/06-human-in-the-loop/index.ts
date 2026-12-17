import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import { Command } from "@langchain/langgraph";
import type { Decision, HITLRequest, HITLResponse, Interrupt } from "langchain";
import { stdin, stdout } from "node:process";
import { createInterface, type Interface } from "node:readline/promises";
import { agent } from "./agent";

const DEFAULT_PROMPT =
  "Envoie un email cordial à alice@example.com avec le sujet 'Facture' pour confirmer le paiement de 150€.";

async function askDecision(
  rl: Interface,
  name: string,
  args: Record<string, unknown>,
  description?: string,
): Promise<Decision> {
  console.log(`\n[HITL] ${description ?? "Validation requise"}`);
  console.log(`Outil : ${name}`);
  console.log(`Args  : ${JSON.stringify(args, null, 2)}`);

  const choice = (
    await rl.question("Décision ([a]pprove / [e]dit / [r]eject) : ")
  )
    .trim()
    .toLowerCase();

  if (choice === "e" || choice === "edit") {
    const raw = await rl.question(
      "Champs JSON à modifier (fusionnés avec les args, Entrée = inchangés) : ",
    );
    let editedArgs = args;
    if (raw.trim()) {
      try {
        // Fusion partielle pour conserver les champs requis non modifiés.
        editedArgs = { ...args, ...JSON.parse(raw) };
      } catch {
        console.log("JSON invalide, arguments initiaux conservés.");
      }
    }
    return { type: "edit", editedAction: { name, args: editedArgs } };
  }

  if (choice === "r" || choice === "reject") {
    const reason = (await rl.question("Raison du refus : ")).trim();
    // Le middleware injecte ce message brut comme ToolMessage : on précise explicitement le refus au LLM.
    const message = reason
      ? `Action rejetée par l'utilisateur (outil non exécuté) : ${reason}`
      : "Action rejetée par l'utilisateur (outil non exécuté).";
    return { type: "reject", message };
  }

  return { type: "approve" };
}

async function main() {
  const prompt = process.argv.slice(2).join(" ") || DEFAULT_PROMPT;
  // thread_id obligatoire pour rattacher la reprise (Command) à l'exécution mise en pause.
  const config = { configurable: { thread_id: "hitl-session-1" } };
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    let result = await agent.invoke(
      { messages: [new HumanMessage(prompt)] },
      config,
    );

    // Tant que le middleware déclenche une interruption, on collecte la décision puis on reprend.
    while (result.__interrupt__?.length) {
      const interrupt = result.__interrupt__[0] as Interrupt<HITLRequest>;
      const decisions: Decision[] = [];

      for (const action of interrupt.value.actionRequests) {
        decisions.push(
          await askDecision(rl, action.name, action.args, action.description),
        );
      }

      const resume: HITLResponse = { decisions };
      result = await agent.invoke(new Command({ resume }), config);
    }

    for (const msg of result.messages) {
      if (ToolMessage.isInstance(msg)) {
        console.log(`\n[tool_result] ${msg.name} -> ${msg.content}`);
      }
    }

    console.log("\n" + result.messages.at(-1)?.content);
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
