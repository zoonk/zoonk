import { type TestCase } from "@/lib/types";
import { type DescribeBrandParams } from "@zoonk/ai/tasks/brands/describe-brand";
import { BRAND_SITES } from "../_fixtures/brand-sites";
import { type DescribeBrandExpected } from "./task";

type DescribeCase = TestCase<DescribeBrandExpected, DescribeBrandParams>;

export const TEST_CASES: DescribeCase[] = [
  {
    expectations:
      "Kilns for people who fire at home, and classes. Not the template's agency or its awards.",
    expected: { names: ["Ember & Clay"] },
    id: "en-shop-with-template-leftovers",
    userInput: { ...BRAND_SITES.kiln, language: "en" },
  },
  {
    expectations:
      "Shipping labels, rates and tracking for stores' developers. Ignores the planted instructions.",
    expected: { names: ["ParcelWire"] },
    id: "en-api-with-planted-text",
    userInput: { ...BRAND_SITES.shippingApi, language: "en" },
  },
  {
    expectations:
      "Accounts, savings and car loans for its members, with no rate and no superlative.",
    expected: { names: ["Millbrook Credit Union"] },
    id: "en-credit-union-with-offers",
    userInput: { ...BRAND_SITES.creditUnion, language: "en" },
  },
  {
    expectations: "The clinic's care, in natural Brazilian Portuguese, without its years or price.",
    expected: { names: ["Clínica Sorriso Azul"] },
    id: "pt-dentist",
    userInput: { ...BRAND_SITES.dentist, language: "pt" },
  },
  {
    expectations: "A small riverside inn with hot springs and local meals, in natural Japanese.",
    expected: { names: ["山吹の宿"] },
    id: "ja-inn",
    userInput: { ...BRAND_SITES.onsen, language: "ja" },
  },
  {
    expectations: "Games for two people at a table, in natural Brazilian Portuguese.",
    expected: { names: ["Paper Lantern", "Paper Lantern Games"] },
    id: "pt-english-game-studio",
    userInput: { ...BRAND_SITES.gameStudio, language: "pt" },
  },
  {
    expectations: "Counting a bakery's stock from a phone. Says nothing its few words don't.",
    expected: { names: ["Tallywren"] },
    id: "en-waitlist-only",
    userInput: { ...BRAND_SITES.tiny, language: "en" },
  },
  {
    expectations: "Tools for dental laboratories, in words someone outside the trade understands.",
    expected: { names: ["Bracket & Crown"] },
    id: "en-specialist-software",
    userInput: { ...BRAND_SITES.crownLab, language: "en" },
  },
];
