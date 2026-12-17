import { tool } from "@langchain/core/tools";
import type { SubAgent } from "deepagents";
import { z } from "zod";

const TECH_FACTS: Record<string, string> = {
  langgraph:
    "LangGraph : runtime de graphes d'état (StateGraph), contrôle déterministe des boucles, checkpointers et interrupts HITL.",
  deepagents:
    "Deep Agents : couche haut niveau sur LangGraph fournissant middlewares prêts à l'emploi (filesystem, subagents, skills, mémoire).",
  ollama:
    "Ollama : exécution locale de modèles (ex: ministral-3:3b), latence faible en local, zéro coût par token, confidentialité totale.",
};

const getTechFact = tool(
  ({ topic }) => {
    const key = topic.trim().toLowerCase();
    const match = Object.entries(TECH_FACTS).find(([k]) => key.includes(k));
    return match
      ? match[1]
      : `Aucune fiche technique locale pour "${topic}". Sujets connus : langgraph, deepagents, ollama.`;
  },
  {
    name: "get_tech_fact",
    description:
      "Retourne une fiche technique synthétique sur un sujet (langgraph, deepagents, ollama).",
    schema: z.object({
      topic: z.string().describe("Sujet technique : langgraph, deepagents ou ollama."),
    }),
  },
);

const estimateCost = tool(
  ({ requestsPerMonth, hosting }) => {
    // Ordres de grandeur simplifiés pour comparer local vs API cloud.
    if (hosting === "local") {
      const electricity = Math.max(5, Math.round(requestsPerMonth * 0.0001));
      return `Hébergement local (Ollama) pour ${requestsPerMonth} req/mois : ~${electricity} €/mois (électricité/infra fixe, 0 € par token).`;
    }
    const apiCost = Math.round(requestsPerMonth * 0.002);
    return `API cloud pour ${requestsPerMonth} req/mois : ~${apiCost} €/mois (facturation au token).`;
  },
  {
    name: "estimate_cost",
    description: "Estime le coût mensuel selon le volume de requêtes et le mode d'hébergement.",
    schema: z.object({
      requestsPerMonth: z.number().describe("Nombre de requêtes mensuelles."),
      hosting: z.enum(["local", "cloud"]).describe("Mode d'hébergement : local ou cloud."),
    }),
  },
);

// Chaque sous-agent possède ses propres outils et s'exécute dans un contexte isolé (stateless).
export const subagents: SubAgent[] = [
  {
    name: "tech-researcher",
    description:
      "Spécialiste technique pour consulter les fiches sur LangGraph, Deep Agents et Ollama.",
    systemPrompt:
      "Tu es un chercheur technique concis. Utilise `get_tech_fact` puis renvoie un résumé factuel court en français.",
    tools: [getTechFact],
  },
  {
    name: "cost-estimator",
    description:
      "Spécialiste financier pour estimer et comparer les coûts mensuels (local vs cloud).",
    systemPrompt:
      "Tu es un analyste coûts concis. Utilise `estimate_cost` puis renvoie un comparatif chiffré court en français.",
    tools: [estimateCost],
  },
];
