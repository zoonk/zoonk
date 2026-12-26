import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { HSE_NOISE, HSE_NOISE_GUIDE, NOISE, NOISE_NORTHERN_IRELAND } from "./texts/hazards";

const regulation = inBoth(NOISE, NOISE_NORTHERN_IRELAND);
const READ = [NOISE, NOISE_NORTHERN_IRELAND];

export const gbNoise: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: regulation("10(2)"),
      id: "hearing",
      words: {
        en: "What noise does to your hearing, how to notice and report it, and the hearing tests you can have",
      },
    },
    {
      by: "person",
      from: regulation("10(2)"),
      id: "protection",
      who: { en: "Somebody who knows the work" },
      words: {
        en: "How loud it is there, what’s done about it, and wearing the ear protection right",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: regulation("10(2)"),
      kind: "says",
      words: { en: "Your look at the risks: what you found is part of the training" },
    },
  ],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [silent(...READ)],
      from: regulation("10(1)"),
      holds: [silent(...READ)],
      id: "exposed",
      lasts: [silent(...READ)],
      reaches: [{ does: ["loudNoise"] }],
      starts: [
        {
          from: regulation("10(3)"),
          kind: "says",
          words: { en: "The work or how it’s done changes a lot" },
        },
      ],
      who: { en: "Whoever works in loud noise, and their safety representatives" },
    },
  ],
  id: "gb-noise",
  languages: ["en"],
  name: { en: "Loud noise at work" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "noise",
  texts: [...READ, HSE_NOISE, HSE_NOISE_GUIDE, ...SAFETY_COST_TEXTS],
  who: {
    from: [
      ...regulation("10(1)", "2(1)", "4(1)"),
      { article: "80 decibels", text: HSE_NOISE.id },
      { article: "Do I have a noise problem at work?", text: HSE_NOISE_GUIDE.id },
    ],
    words: {
      en: "Every company where somebody works in 80 decibels or more, on average over a day or a week, or hears very loud bangs. A sign of it: people 2 metres apart have to raise their voices for part of the day. Bars and clubs with loud music count.",
    },
  },
});
