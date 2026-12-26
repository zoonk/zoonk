import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { GREAT_BRITAIN, UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { COSHH, COSHH_NORTHERN_IRELAND, HSE_CHEMICALS } from "./texts/hazards";

const regulation = inBoth(COSHH, COSHH_NORTHERN_IRELAND);

export const gbChemicals: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: regulation("12(2)"),
      id: "dangers",
      words: { en: "The names of the products they use, and what each can do to them" },
    },
    {
      by: "person",
      from: regulation("12(2)"),
      id: "precautions",
      who: { en: "Somebody who knows the work" },
      words: {
        en: "What to do to stay safe with them, there at work, and where the safety sheets are",
      },
    },
  ],
  asksMore: silent(COSHH, COSHH_NORTHERN_IRELAND),
  before: [
    {
      from: regulation("12(2)"),
      kind: "says",
      words: { en: "Your look at the risks: what you found is part of the training" },
    },
  ],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(COSHH, COSHH_NORTHERN_IRELAND)],
      first: [silent(COSHH, COSHH_NORTHERN_IRELAND)],
      from: regulation("12(1)"),
      holds: [silent(COSHH, COSHH_NORTHERN_IRELAND)],
      id: "exposed",
      lasts: [silent(COSHH, COSHH_NORTHERN_IRELAND)],
      reaches: [{ does: ["chemicals"] }],
      starts: [
        {
          from: regulation("12(3)(a)"),
          kind: "says",
          words: { en: "The work or the products change" },
        },
      ],
      who: { en: "Whoever works with something bad for their health, cleaners too" },
    },
  ],
  id: "gb-chemicals",
  languages: ["en"],
  name: { en: "Chemicals at work (COSHH)" },
  online: [silent(COSHH, COSHH_NORTHERN_IRELAND)],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [silent(COSHH, COSHH_NORTHERN_IRELAND)],
    keeps: [
      {
        fields: [],
        for: { places: GREAT_BRITAIN },
        from: [{ article: "Records", text: HSE_CHEMICALS.id }],
        kind: "says",
        words: {
          en: "A basic record of who was trained. The safety agency asks for it, the regulations don’t.",
        },
      },
      silent(COSHH_NORTHERN_IRELAND),
    ],
  },
  subject: "chemicals",
  texts: [COSHH, COSHH_NORTHERN_IRELAND, HSE_CHEMICALS, ...SAFETY_COST_TEXTS],
  who: {
    from: [...regulation("12(1)"), { article: "Who", text: HSE_CHEMICALS.id }],
    words: {
      en: "Every company where somebody works with something bad for their health. Strong cleaners, paint, glue, hair products and dust can be among them.",
    },
  },
});
