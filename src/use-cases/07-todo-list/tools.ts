import { tool } from "@langchain/core/tools";
import { z } from "zod";

const WEATHER: Record<string, string> = {
  lyon: "17°C, ensoleillé",
  paris: "14°C, nuageux",
  bordeaux: "16°C, averses légères",
};

const TRAINS: Record<string, string> = {
  lyon: "TGV 08h15 -> 10h12, 65 € A/R",
  paris: "TGV 07h40 -> 09h35, 79 € A/R",
  bordeaux: "TGV 09h00 -> 11h10, 88 € A/R",
};

const HOTELS: Record<string, string> = {
  lyon: "Hôtel Confluence (centre), 115 € / nuit",
  paris: "Hôtel Bastille, 145 € / nuit",
  bordeaux: "Hôtel Chartrons, 105 € / nuit",
};

const RESTAURANTS: Record<string, string> = {
  lyon: "Bouchon Daniel & Denise, menu 34 €",
  paris: "Bouillon Pigalle, menu 28 €",
  bordeaux: "Le Quatrième Mur, menu 39 €",
};

const citySchema = z.object({
  city: z.string().describe("Nom de la ville (ex: Lyon, Paris, Bordeaux)."),
});

const lookup = (table: Record<string, string>, city: string) =>
  table[city.trim().toLowerCase()] ?? `Aucune donnée disponible pour ${city}.`;

export const getWeather = tool(({ city }) => lookup(WEATHER, city), {
  name: "get_weather",
  description: "Retourne la météo prévue pour une ville.",
  schema: citySchema,
});

export const searchTrains = tool(({ city }) => lookup(TRAINS, city), {
  name: "search_trains",
  description: "Recherche un train disponible et son prix pour une ville.",
  schema: citySchema,
});

export const searchHotels = tool(({ city }) => lookup(HOTELS, city), {
  name: "search_hotels",
  description:
    "Recherche un hôtel disponible et son tarif par nuit pour une ville.",
  schema: citySchema,
});

export const searchRestaurants = tool(({ city }) => lookup(RESTAURANTS, city), {
  name: "search_restaurants",
  description: "Recommande un restaurant et son tarif moyen pour une ville.",
  schema: citySchema,
});

export const tools = [
  getWeather,
  searchTrains,
  searchHotels,
  searchRestaurants,
];
