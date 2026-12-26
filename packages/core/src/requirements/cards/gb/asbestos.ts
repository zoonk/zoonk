import { type LawGroup, type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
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
      words: { en: "The work or how it’s done changes" },
    },
  ],
} satisfies Partial<LawGroup>;

export const gbAsbestos: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [...regulation("10(1)"), agency("Asbestos awareness")],
      id: "aware",
      words: { en: "Where asbestos hides, why it’s dangerous, and stopping before touching it" },
    },
    {
      by: "person",
      for: { groups: ["works-with-it"] },
      from: [...regulation("10(1)"), agency("Selecting a competent trainer")],
      id: "work",
      who: { en: "A trainer who has worked with asbestos" },
      words: { en: "Working with it safely, for whoever has to" },
    },
  ],
  asksMore: silent(...READ),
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
            en: "Regularly, says the law, with no number. The safety agency says a short reminder is enough, and that no law asks for the whole course every year.",
          },
        },
      ],
      id: "could-disturb",
      who: {
        en: "Whoever could disturb it by drilling, cutting or repairing, and whoever supervises them",
      },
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
      en: "Every company where somebody drills, cuts or repairs the fabric of a building from before 2000: a caretaker or a shop fitter as much as a builder.",
    },
  },
});
