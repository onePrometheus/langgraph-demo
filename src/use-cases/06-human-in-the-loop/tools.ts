import { tool } from "@langchain/core/tools";
import { z } from "zod";

const MOCK_BALANCES: Record<string, string> = {
  courant: "1 420,50 €",
  epargne: "8 300,00 €",
};

export const getAccountBalance = tool(
  ({ account }) => {
    const balance = MOCK_BALANCES[account.trim().toLowerCase()];
    return balance
      ? `Solde du compte ${account} : ${balance}`
      : `Compte "${account}" introuvable.`;
  },
  {
    name: "get_account_balance",
    description: "Consulte le solde d'un compte (courant ou epargne).",
    schema: z.object({
      account: z.string().describe("Type de compte : courant ou epargne."),
    }),
  },
);

export const sendEmail = tool(
  ({ to, subject, body }) => {
    // Simulation d'envoi (aucun email réel n'est expédié).
    return `Email envoyé à ${to} | Sujet : "${subject}" | Corps : "${body}"`;
  },
  {
    name: "send_email",
    description: "Envoie un email à un destinataire.",
    schema: z.object({
      to: z.string().describe("Adresse email du destinataire."),
      subject: z.string().describe("Sujet de l'email."),
      body: z.string().describe("Contenu du message."),
    }),
  },
);

export const tools = [getAccountBalance, sendEmail];
