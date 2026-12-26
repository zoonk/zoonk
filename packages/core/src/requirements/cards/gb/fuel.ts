import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { FUEL, FUEL_NORTHERN_IRELAND, HSE_FUEL } from "./texts/dangerous-work";

const regulation = inBoth(FUEL, FUEL_NORTHERN_IRELAND);
const READ = [FUEL, FUEL_NORTHERN_IRELAND];

export const gbFuel: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: regulation("9(1)(b)"),
      id: "dangers",
      words: { en: "What can catch fire or explode there, by name, and what sets it off" },
    },
    {
      by: "person",
      from: regulation("9(1)(a)", "9(1)(b)"),
      id: "precautions",
      who: { en: "Somebody who knows the place" },
      words: {
        en: "What to do to keep it from happening, and if it does, and where the safety sheets are",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: regulation("9(1)(c)"),
      kind: "says",
      words: { en: "Your look at the risks: what you found is part of the training" },
    },
  ],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [silent(...READ)],
      from: regulation("9(1)(a)"),
      holds: [silent(...READ)],
      id: "near-it",
      lasts: [silent(...READ)],
      reaches: [{ does: ["fuel"] }],
      starts: [
        {
          from: regulation("9(2)(a)"),
          kind: "says",
          words: { en: "The work or how it’s done changes a lot" },
        },
      ],
      who: { en: "Whoever works where fuel, gas or dust could catch fire or explode" },
    },
  ],
  id: "gb-fuel",
  languages: ["en"],
  name: { en: "Fuel, gas and what can explode" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "fuel",
  texts: [...READ, HSE_FUEL, ...SAFETY_COST_TEXTS],
  who: {
    from: [...regulation("9(1)(a)"), { article: "What counts", text: HSE_FUEL.id }],
    words: {
      en: "Every company with something at work that can catch fire or explode: fuel, gas, solvents, or dust from flour or wood.",
    },
  },
});
