import { tool } from "@langchain/core/tools";
import { z } from "zod";

const MOCK_WEATHER: Record<string, string> = {
  paris: "14°C, nuageux",
  lyon: "17°C, ensoleillé",
  marseille: "21°C, ciel dégagé",
  bordeaux: "16°C, averses légères",
  lille: "11°C, venteux",
};

export const getWeather = tool(
  ({ city }) => {
    const forecast = MOCK_WEATHER[city.trim().toLowerCase()];
    return forecast
      ? `${city} : ${forecast}`
      : `Aucune donnée météo disponible pour ${city}.`;
  },
  {
    name: "get_weather",
    description: "Retourne la météo actuelle d'une ville donnée.",
    schema: z.object({
      city: z.string().describe("Nom de la ville, ex: Paris, Lyon."),
    }),
  },
);

export const calculate = tool(
  ({ operation, a, b }) => {
    switch (operation) {
      case "add":
        return String(a + b);
      case "subtract":
        return String(a - b);
      case "multiply":
        return String(a * b);
      case "divide":
        return b === 0 ? "Erreur : division par zéro." : String(a / b);
    }
  },
  {
    name: "calculate",
    description: "Effectue une opération arithmétique entre deux nombres.",
    schema: z.object({
      operation: z
        .enum(["add", "subtract", "multiply", "divide"])
        .describe("Opération à effectuer."),
      a: z.number().describe("Premier nombre."),
      b: z.number().describe("Deuxième nombre."),
    }),
  },
);

export const tools = [getWeather, calculate];
