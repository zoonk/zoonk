import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import {
  ASBESTOS,
  ASBESTOS_NORTHERN_IRELAND,
  HSE_ASBESTOS,
  HSE_ASBESTOS_TRAINING,
} from "./texts/hazards";

const regulation = inBoth(ASBESTOS, ASBESTOS_NORTHERN_IRELAND);
const agency = (article: string) => ({ article, text: HSE_ASBESTOS_TRAINING.id });
const READ = [ASBESTOS, ASBESTOS_NORTHERN_IRELAND];

const shared = {
  first: [silent(...READ)],
  from: regulation("10(1)"),
  holds: [silent(...READ)],
  lasts: [silent(...READ)],
  reaches: [{ does: ["oldBuildings"] }],
  starts: [
    {
      from: regulation("10(2)(b)"),
      kind: "says",
      words: { en: "The work or how it’s done changes a lot" },
    },
  ],
} satisfies Partial<LawGroup>;

export const gbAsbestos: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [...regulation("10(1)"), agency("Asbestos awareness")],
      id: "aware",
      words: {
        en: "Where asbestos hides, why it’s dangerous, above all to smokers, stopping before touching it, and what to do if some gets loose",
      },
    },
    {
      by: "person",
      for: { groups: ["works-with-it"] },
      from: [
        ...regulation("10(1)"),
        agency("Selecting a competent trainer"),
        agency("Licensable work"),
      ],
      id: "work",
      who: { en: "A trainer who has worked with asbestos" },
      words: {
        en: "Working with it safely, as far as that work needs. The riskiest kind needs a licence",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [
    {
      from: regulation("10(2)(c)"),
      kind: "says",
      words: { en: "Your look at the risks: what you found is part of the training" },
    },
  ],
  cost: SAFETY_COST,
  groups: [
    {
      ...shared,
      again: [
        {
          from: [...regulation("10(2)(a)"), agency("Refreshing asbestos awareness")],
          kind: "says",
          months: "companySets",
          words: {
            en: "Regularly, says the law, with no number. A short reminder is enough, says the safety agency.",
          },
        },
      ],
      id: "could-disturb",
      who: { en: "Whoever could disturb it, and whoever supervises them" },
    },
    {
      ...shared,
      again: [
        {
          from: [...regulation("10(2)(a)"), agency("Refreshing work with asbestos")],
          kind: "says",
          months: 12,
          words: { en: "Regularly, says the law. Every year is the safety agency’s guidance." },
        },
      ],
      id: "works-with-it",
      who: { en: "Whoever has to work with asbestos itself" },
    },
  ],
  id: "gb-asbestos",
  languages: ["en"],
  name: { en: "Asbestos" },
  online: [
    {
      from: [agency("Asbestos awareness")],
      kind: "says",
      words: { en: "Knowing about it, yes. Whoever works with asbestos needs more than that." },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [silent(...READ)],
    keeps: [
      {
        fields: ["personName", "content"],
        from: [agency("Record keeping"), agency("Certificates of training")],
        kind: "says",
        words: {
          en: "What each person was taught. The safety agency asks for it, and no law asks for a certificate.",
        },
      },
    ],
  },
  subject: "asbestos",
  texts: [...READ, HSE_ASBESTOS_TRAINING, HSE_ASBESTOS, ...SAFETY_COST_TEXTS],
  who: {
    from: [
      ...regulation("10(1)"),
      { article: "Buildings from before 2000", text: HSE_ASBESTOS.id },
    ],
    words: {
      en: "Every company where somebody could disturb asbestos, mostly by drilling, cutting or repairing a building from before 2000: a caretaker as much as a builder.",
    },
  },
});
