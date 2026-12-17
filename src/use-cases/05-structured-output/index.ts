import { graph } from "./graph";

const DEFAULT_INPUT =
  "L'export CSV plante avec une erreur 500 quand il y a des accents.";

async function main() {
  const input = process.argv.slice(2).join(" ") || DEFAULT_INPUT;

  const result = await graph.invoke({ input });

  // result.analysis est directement un objet typé (TicketAnalysis | null).
  console.log(JSON.stringify(result.analysis, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
