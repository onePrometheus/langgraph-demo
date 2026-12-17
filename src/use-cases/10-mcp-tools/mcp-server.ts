import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const CATALOG: Record<string, { stock: number; priceEur: number }> = {
  clavier: { stock: 12, priceEur: 129 },
  souris: { stock: 34, priceEur: 69 },
  ecran: { stock: 5, priceEur: 349 },
  casque: { stock: 0, priceEur: 189 },
};

const EUR_RATES: Record<"USD" | "GBP" | "JPY", number> = {
  USD: 1.08,
  GBP: 0.85,
  JPY: 162,
};

const server = new McpServer({
  name: "demo-catalog-mcp",
  version: "1.0.0",
});

server.registerTool(
  "get_stock",
  {
    description: "Consulte le stock disponible et le prix en euros d'un produit.",
    inputSchema: {
      product: z.string().describe("Nom du produit : clavier, souris, ecran ou casque."),
    },
  },
  async ({ product }) => {
    const item = CATALOG[product.trim().toLowerCase()];
    const text = item
      ? `${product} : ${item.stock} en stock, prix ${item.priceEur} EUR.`
      : `Produit "${product}" introuvable dans le catalogue.`;
    return { content: [{ type: "text", text }] };
  },
);

server.registerTool(
  "convert_eur",
  {
    description: "Convertit un montant en euros vers USD, GBP ou JPY.",
    inputSchema: {
      amount: z.number().describe("Montant en euros."),
      currency: z.enum(["USD", "GBP", "JPY"]).describe("Devise cible."),
    },
  },
  async ({ amount, currency }) => {
    const converted = (amount * EUR_RATES[currency]).toFixed(2);
    return {
      content: [{ type: "text", text: `${amount} EUR = ${converted} ${currency}` }],
    };
  },
);

// En transport stdio, stdout est réservé au protocole JSON-RPC MCP (ne jamais utiliser console.log ici).
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
