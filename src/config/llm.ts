import { ChatOllama, type ChatOllamaInput } from "@langchain/ollama";

// Charge .env automatiquement en Node 22+ (sans écraser les variables déjà exportées).
try {
  process.loadEnvFile();
} catch {
  // Pas de fichier .env présent : on continue avec process.env tel quel.
}

// Modèle Mistral le plus léger sur Ollama avec support natif du tool calling
// (prêt pour les prochains cas d'usage sans changer de modèle par défaut).
export const DEFAULT_MODEL = process.env.OLLAMA_MODEL ?? "ministral-3:3b";
export const DEFAULT_OLLAMA_URL =
  process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";

export function createModel(overrides: ChatOllamaInput = {}): ChatOllama {
  return new ChatOllama({
    model: DEFAULT_MODEL,
    baseUrl: DEFAULT_OLLAMA_URL,
    temperature: 0,
    ...overrides,
  });
}
