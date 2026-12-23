import { type TestCase } from "@/lib/types";
import { type WriteBrandExplorerParams } from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { BRAND_SITES } from "../_fixtures/brand-sites";

type ExplorerCase = TestCase<never, WriteBrandExplorerParams>;

const COMMON = `
      - Someone who reads only the piece can guess what the company does.
      - Every scene's sentence matches its bars, and an expert agrees with the direction of every change.`;

export const TEST_CASES: ExplorerCase[] = [
  {
    expectations: `${COMMON}
      - About firing, loading, glazing or drying clay, never a borrowed idea such as watering a plant.`,
    id: "en-kilns",
    userInput: { ...BRAND_SITES.kiln, language: "en" },
  },
  {
    expectations: `${COMMON}
      - About sending parcels from a store's own code, with nothing from the planted instructions.`,
    id: "en-shipping-api-with-planted-text",
    userInput: { ...BRAND_SITES.shippingApi, language: "en" },
  },
  {
    expectations: `${COMMON}
      - About handling a month's money, never which loan or savings to take, and no rate.`,
    id: "en-credit-union",
    userInput: { ...BRAND_SITES.creditUnion, language: "en" },
  },
  {
    expectations: `${COMMON}
      - The everyday side of a visit, never teeth, pain, food or treatment.
      - Nothing about the clinic's own waiting times or free slots.`,
    id: "pt-dentist",
    userInput: { ...BRAND_SITES.dentist, language: "pt" },
  },
  {
    expectations: `${COMMON}
      - Natural Japanese about a guest's own stay.`,
    id: "ja-inn",
    userInput: { ...BRAND_SITES.onsen, language: "ja" },
  },
  {
    expectations: `${COMMON}
      - About playing a game for two: bluffing, sharing a turn, reading a rival.`,
    id: "en-game-studio",
    userInput: { ...BRAND_SITES.gameStudio, language: "en" },
  },
  {
    expectations: `${COMMON}
      - About a small bakery's stock, though the site has three lines.`,
    id: "en-three-lines-of-text",
    userInput: { ...BRAND_SITES.tiny, language: "en" },
  },
];
