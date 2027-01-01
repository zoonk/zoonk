import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { GREAT_BRITAIN, UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import {
  HSENI,
  HSENI_TRAINING,
  HSE_TRAINING,
  NHS_BURNS,
  SAFETY_ACT,
  SAFETY_NORTHERN_IRELAND,
  SAFETY_REGULATIONS,
} from "./texts/safety";

const READ = [SAFETY_REGULATIONS, SAFETY_NORTHERN_IRELAND];

const regulation = (...articles: string[]) =>
  inBoth(
    SAFETY_REGULATIONS,
    SAFETY_NORTHERN_IRELAND,
  )(...articles.map((article) => `regulation ${article}`));

const act = (article: string) => ({ article, text: SAFETY_ACT.id });
const agency = (article: string) => ({ article, text: HSE_TRAINING.id });

const WHO_NEEDS_IT = agency("Who needs health and safety training?");

export const gbSafetyBasics: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [...regulation("10(1)(a)"), WHO_NEEDS_IT],
      id: "risks",
      words: { en: "The dangers of your job and your workplace" },
    },
    {
      by: "lesson",
      from: regulation("10(1)(b)"),
      id: "protection",
      words: { en: "What your company does to protect you, and your part in it" },
    },
    {
      by: "lesson",
      from: [...regulation("10(1)(c) and (d)"), WHO_NEEDS_IT],
      id: "emergencies",
      words: { en: "First aid, fire and getting out: what to do and who to look for" },
    },
    {
      by: "lesson",
      for: { places: GREAT_BRITAIN },
      from: [act("section 7"), { article: "regulation 14", text: SAFETY_REGULATIONS.id }],
      id: "your-duties",
      words: { en: "Looking after yourself and others, and using equipment as you were shown" },
    },
    {
      by: "lesson",
      from: [WHO_NEEDS_IT],
      id: "speak-up",
      words: { en: "How to say that something isn’t safe" },
    },
    {
      by: "company",
      from: regulation("13(1) and (2)"),
      id: "job-training",
      todo: { en: "Train each job on its own risks" },
      words: { en: "Training for each job’s own risks, that matches what the person can do" },
    },
    {
      by: "company",
      from: [...regulation("10(1)"), WHO_NEEDS_IT],
      id: "safety-information",
      todo: { en: "Tell people the risks you found" },
      words: {
        en: "Clear information on the risks you found, and closer supervision of new and young people",
      },
    },
    {
      alsoIn: [
        {
          places: [
            { country: "GB", region: "ENG" },
            { country: "GB", region: "SCT" },
            { country: "GB", region: "WLS" },
          ],
          words: { en: "In England, Scotland and Wales nobody can be charged for it" },
        },
      ],
      by: "company",
      from: [...regulation("13(3)(c)"), act("section 9")],
      id: "paid-time",
      todo: { en: "Give the training in working hours" },
      words: { en: "The training in working hours" },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "law",
  before: [
    {
      from: regulation("3(6)", "10(1)(a)"),
      kind: "says",
      words: {
        en: "Your look at the risks at work, since people have to be told what you found. With 5 employees or more, it’s in writing",
      },
    },
  ],
  check: [],
  cost: SAFETY_COST,
  groups: [
    {
      again: [
        {
          from: regulation("13(3)(a)"),
          kind: "says",
          months: "companySets",
          words: { en: "“Where appropriate”, says the law, with no number." },
        },
      ],
      first: [
        {
          countedFrom: "firstDay",
          from: regulation("13(2)(a)"),
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [...regulation("13"), act("section 2(2)(c)")],
      holds: [silent(...READ)],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(...READ)],
      starts: [
        {
          from: regulation("13(2)(b)"),
          kind: "says",
          words: {
            en: "A new role, place, tool or way of working brings them new or bigger risks",
          },
        },
      ],
      who: { en: "Every employee" },
    },
  ],
  id: "gb-safety-basics",
  languages: ["en"],
  lessons: [
    { covers: ["risks"], picture: "warning triangle", title: { en: "What can hurt you here" } },
    {
      covers: ["protection", "your-duties", "job-training"],
      picture: "hard hat",
      title: { en: "Who does what to keep you safe" },
    },
    {
      covers: ["emergencies"],
      from: [{ article: "20 minutes", text: NHS_BURNS.id }],
      picture: "medical cross",
      title: { en: "When something goes wrong" },
    },
    {
      covers: ["speak-up", "safety-information"],
      from: [{ article: "0800 0320 121", text: HSENI.id }],
      picture: "speech bubble",
      title: { en: "“That doesn’t look safe”" },
    },
  ],
  name: { en: "Safety basics" },
  needs: [
    { id: "risks", words: { en: "What your risk assessment found, for each kind of work" } },
    { id: "emergencyPlan", words: { en: "What to do in an emergency, in each workplace" } },
    { id: "contacts", words: { en: "Who’s in charge of safety and first aid" } },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [agency("How can I do it?, Step 3")],
      kind: "says",
      words: {
        en: "The basics, yes: the safety agency lists learning on a computer among the ways to do it. A risky task still needs its own training on the job.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [silent(...READ)],
    keeps: [
      {
        fields: [],
        from: [
          agency("How can I do it?, Step 5"),
          { article: "Should I keep training records?", text: HSENI_TRAINING.id },
        ],
        kind: "says",
        words: {
          en: "No law asks for a record of this training. The safety agencies say one helps: who was trained, in what and when.",
        },
      },
    ],
  },
  subject: "safetyBasics",
  texts: [...READ, ...SAFETY_COST_TEXTS, HSE_TRAINING, HSENI_TRAINING, NHS_BURNS, HSENI],
  who: {
    alsoIn: [
      {
        places: [{ country: "GB", region: "NIR" }],
        words: { en: "Northern Ireland has its own regulations, which ask for the same training." },
      },
    ],
    from: [
      { article: "regulation 2(1)", text: SAFETY_REGULATIONS.id },
      ...regulation("13"),
      act("section 2(2)(c)"),
    ],
    leavesOut: [
      {
        from: [
          { article: "regulation 2(1)", text: SAFETY_REGULATIONS.id },
          { article: "regulation 2(1)", text: SAFETY_NORTHERN_IRELAND.id },
        ],
        words: { en: "A ship’s crew, for their normal work on board" },
      },
    ],
    words: { en: "Every employer in the United Kingdom." },
  },
};
