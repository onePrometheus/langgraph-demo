import { ToolMessage } from "@langchain/core/messages";
import { createFilesystemMiddleware, FilesystemBackend } from "deepagents";
import { createAgent, createMiddleware } from "langchain";
import path from "node:path";
import { createModel } from "../../config/llm";

// Dossier isolé manipulé par l'agent : virtualMode bloque toute évasion via ../ ou ~/.
export const WORKSPACE_DIR = path.resolve(__dirname, "workspace");

// @langchain/ollama exige ToolMessage.content en string, alors que read_file (deepagents)
// renvoie des blocs [{ type: "text", text }] : on aplatit juste avant l'appel au modèle.
const ollamaToolMessageCompat = createMiddleware({
  name: "ollamaToolMessageCompat",
  wrapModelCall: (request, handler) => {
    const messages = request.messages.map((msg) =>
      ToolMessage.isInstance(msg) && typeof msg.content !== "string"
        ? new ToolMessage({
            id: msg.id,
            name: msg.name,
            tool_call_id: msg.tool_call_id,
            content: msg.text,
          })
        : msg,
    );
    return handler({ ...request, messages });
  },
});

export const agent = createAgent({
  model: createModel(),
  systemPrompt:
    "Tu es un assistant concis qui répond en français. Utilise tes outils fichiers sur la racine '/' pour explorer, lire ou écrire dans le workspace.",
  middleware: [
    ollamaToolMessageCompat,
    createFilesystemMiddleware({
      // FilesystemBackend accède au disque dans WORKSPACE_DIR (StateBackend garde tout en mémoire).
      backend: new FilesystemBackend({
        rootDir: WORKSPACE_DIR,
        virtualMode: true,
      }),
      // Allowlist d'outils exposés au modèle (sans delete ni execute).
      tools: ["ls", "read_file", "write_file", "edit_file", "grep"],
    }),
  ],
});
