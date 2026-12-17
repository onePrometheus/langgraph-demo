import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import {
  Command,
  END,
  interrupt,
  MemorySaver,
  START,
  StateGraph,
  StateSchema,
  type GraphNode,
} from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { z } from "zod";
import { createModel } from "../../config/llm";
import { tools } from "./tools";

const TodoItemSchema = z.object({
  task: z.string(),
  status: z.enum(["pending", "completed"]).default("pending"),
  result: z.string().default(""),
});

export type TodoItem = z.infer<typeof TodoItemSchema>;

export interface ReviewDecision {
  approved: boolean;
  feedback?: string;
}

const PlanOutputSchema = z.object({
  tasks: z
    .array(z.string().describe("Une étape courte sans numérotation ni markdown."))
    .min(1)
    .max(6)
    .describe(
      "Tableau ordonné contenant une entrée distincte par étape nécessaire à l'objectif.",
    ),
});

const State = new StateSchema({
  goal: z.string(),
  feedback: z.string().default(""),
  todos: z.array(TodoItemSchema).default([]),
  currentIndex: z.number().default(0),
  summary: z.string().default(""),
});

const baseModel = createModel();
const plannerModel = baseModel.withStructuredOutput(PlanOutputSchema);
const executorModel = baseModel.bindTools(tools);
const toolNode = new ToolNode(tools);

// 1. Génère un plan structuré (ou révise le plan existant en tenant compte du feedback humain).
const plan: GraphNode<typeof State> = async (state) => {
  const existingPlan = state.todos.length
    ? `\nPlan actuel :\n${state.todos.map((t, i) => `${i + 1}. ${t.task}`).join("\n")}`
    : "";
  const userFeedback = state.feedback
    ? `\nAjustement demandé par l'utilisateur : ${state.feedback}`
    : "";

  const { tasks } = await plannerModel.invoke([
    new SystemMessage(
      [
        "Tu es un planificateur. Découpe l'objectif en plusieurs étapes distinctes dans le tableau JSON `tasks`.",
        "Règles : une entrée séparée par besoin mentionné, texte court en français, sans numérotation ni markdown.",
        "Outils disponibles à l'exécution : get_weather, search_trains, search_hotels, search_restaurants.",
        'Exemple : {"tasks": ["Vérifier la météo à Paris", "Rechercher un train pour Paris", "Rechercher un hôtel à Paris"]}.',
      ].join("\n"),
    ),
    new HumanMessage(`Objectif : ${state.goal}${existingPlan}${userFeedback}`),
  ]);

  return {
    todos: tasks.map((task) => ({ task, status: "pending", result: "" })),
    currentIndex: 0,
    feedback: "",
  };
};

// 2. Met le graphe en pause pour validation humaine ; route vers "plan" (ajustement) ou "execute".
const review: GraphNode<typeof State, Record<string, unknown>, "plan" | "execute"> = (
  state,
) => {
  const decision = interrupt({ todos: state.todos }) as ReviewDecision;

  if (!decision.approved) {
    return new Command({
      update: { feedback: decision.feedback ?? "" },
      goto: "plan",
    });
  }

  return new Command({ update: { feedback: "" }, goto: "execute" });
};

// 3. Exécute uniquement la tâche courante (avec outils si pertinent), puis avance le curseur.
const execute: GraphNode<typeof State> = async (state) => {
  const current = state.todos[state.currentIndex];
  const promptMessages = [
    new SystemMessage(
      "Tu exécutes UNE seule étape d'un plan. Utilise l'outil approprié si disponible, puis réponds en une phrase factuelle en français.",
    ),
    new HumanMessage(`Objectif global : ${state.goal}\nÉtape à réaliser : ${current.task}`),
  ];

  const firstReply = await executorModel.invoke(promptMessages);
  let resultText = firstReply.text;

  if (firstReply.tool_calls?.length) {
    const toolOut = await toolNode.invoke({ messages: [firstReply] });
    const finalReply = await baseModel.invoke([
      ...promptMessages,
      firstReply,
      ...toolOut.messages,
    ]);
    resultText = finalReply.text;
  }

  const todos = state.todos.map((item, idx) =>
    idx === state.currentIndex
      ? { ...item, status: "completed" as const, result: resultText }
      : item,
  );

  return { todos, currentIndex: state.currentIndex + 1 };
};

// Arête conditionnelle déterministe : boucle sur "execute" tant qu'il reste des tâches.
function nextStep(state: typeof State.State): "execute" | "summarize" {
  return state.currentIndex < state.todos.length ? "execute" : "summarize";
}

// 4. Synthétise les résultats de toutes les tâches exécutées.
const summarize: GraphNode<typeof State> = async (state) => {
  const completed = state.todos
    .map((t, i) => `${i + 1}. ${t.task} -> ${t.result}`)
    .join("\n");

  const response = await baseModel.invoke([
    new SystemMessage(
      "Fais un récapitulatif direct et concis en français (sans titre superflu ni formule méta) à partir uniquement des résultats fournis.",
    ),
    new HumanMessage(`Objectif : ${state.goal}\n\nRésultats :\n${completed}`),
  ]);

  return { summary: response.text };
};

// Checkpointer requis par interrupt() pour figer le graphe pendant la validation humaine.
const checkpointer = new MemorySaver();

export const graph = new StateGraph(State)
  .addNode("plan", plan)
  .addNode("review", review, { ends: ["plan", "execute"] })
  .addNode("execute", execute)
  .addNode("summarize", summarize)
  .addEdge(START, "plan")
  .addEdge("plan", "review")
  .addConditionalEdges("execute", nextStep, ["execute", "summarize"])
  .addEdge("summarize", END)
  .compile({ checkpointer });
