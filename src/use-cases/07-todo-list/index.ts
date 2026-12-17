import { Command, INTERRUPT, isInterrupted } from "@langchain/langgraph";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { graph, type ReviewDecision, type TodoItem } from "./graph";

const DEFAULT_GOAL =
  "Organise mon déplacement pro d'une nuit à Lyon (météo, train, hôtel) avec le budget total.";

function printPlan(todos: TodoItem[]) {
  console.log("\n[Plan proposé]");
  todos.forEach((item, i) => {
    console.log(`  [ ] ${i + 1}. ${item.task}`);
  });
}

async function main() {
  const goal = process.argv.slice(2).join(" ") || DEFAULT_GOAL;
  const config = { configurable: { thread_id: "todo-plan-session-1" } };
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    // Phase 1 : boucle plan <-> review jusqu'à validation humaine.
    let result = await graph.invoke({ goal }, config);

    while (isInterrupted(result)) {
      const { todos } = result[INTERRUPT][0].value as { todos: TodoItem[] };
      printPlan(todos);

      const input = (
        await rl.question("\nValider [Entrée / ok] ou saisir un ajustement : ")
      ).trim();

      const approved = !input || /^(ok|oui|y|yes)$/i.test(input);
      if (!approved) {
        const resume: ReviewDecision = { approved: false, feedback: input };
        result = await graph.invoke(new Command({ resume }), config);
        continue;
      }

      // Phase 2 : plan validé -> exécution déterministe étape par étape en streaming.
      const stream = await graph.stream(
        new Command({ resume: { approved: true } satisfies ReviewDecision }),
        { ...config, streamMode: "updates" },
      );

      for await (const update of stream) {
        if ("execute" in update && update.execute?.todos) {
          const done = update.execute.todos[update.execute.currentIndex! - 1];
          console.log(`\n[x] ${done.task}\n    -> ${done.result}`);
        } else if ("summarize" in update && update.summarize?.summary) {
          console.log(`\n--- Synthèse ---\n${update.summarize.summary}`);
        }
      }
      break;
    }
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
