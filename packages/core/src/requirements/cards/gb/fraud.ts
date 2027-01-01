import { type LawGroup, type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { UNITED_KINGDOM } from "./places";
import { FRAUD_ACT, FRAUD_ACT_GROUPS, FRAUD_ACT_SIZE, FRAUD_GUIDANCE } from "./texts/crime";

const act = (article: string) => ({ article, text: FRAUD_ACT.id });
const guidance = (article: string) => ({ article, text: FRAUD_GUIDANCE.id });

const SIZE = { article: "section 201(1)", text: FRAUD_ACT_SIZE.id };
const GROUPS = { article: "section 202(1)", text: FRAUD_ACT_GROUPS.id };
const TRAINING = guidance("3.5.1 Training");

const shared = {
  again: [
    {
      from: [TRAINING],
      kind: "says",
      months: "companySets",
      words: {
        en: "The law sets no date. The government suggests keeping it up to date, especially as people change jobs.",
      },
    },
  ],
  first: [silent(FRAUD_ACT, FRAUD_GUIDANCE)],
  from: [act("section 199(1)"), SIZE, GROUPS, guidance("2.6"), TRAINING],
  holds: [silent(FRAUD_ACT, FRAUD_GUIDANCE)],
  lasts: [silent(FRAUD_ACT, FRAUD_GUIDANCE)],
  starts: [{ from: [TRAINING], kind: "says", words: { en: "Somebody moves to another job" } }],
} satisfies Partial<LawGroup>;

export const gbFraud: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, act("section 199(1)")],
      id: "the-offense",
      words: {
        en: "What this law is about: fraud by somebody working for the company, to benefit it or its clients",
      },
    },
    {
      by: "lesson",
      from: [guidance("2.2 Types of fraud covered by the offence")],
      id: "kinds",
      words: { en: "What counts: false claims, hiding facts, false accounts and cheating on tax" },
    },
    {
      by: "lesson",
      from: [guidance("3.2.2 Motive"), guidance("3.3.2 Reducing the motive for fraud")],
      id: "pressure",
      words: { en: "Targets, bonuses and rushing: when good people cut corners" },
    },
    {
      by: "lesson",
      from: [TRAINING, guidance("3.5.2 Whistleblowing")],
      id: "speak-up",
      words: { en: "How to speak up, and how your company protects whoever does" },
    },
    {
      by: "lesson",
      from: [TRAINING],
      id: "procedures",
      words: { en: "What your company does to prevent it" },
    },
    {
      by: "lesson",
      for: { groups: ["managers"] },
      from: [guidance("3.5.2 Whistleblowing")],
      id: "managers",
      words: { en: "For managers: what to do when somebody raises a concern" },
    },
    {
      by: "company",
      from: [guidance("chapter 3"), act("section 199(4)")],
      id: "prevention-plan",
      todo: { en: "Write your plan against fraud" },
      words: {
        en: "Your plan against fraud: the risks you found, what you do about them and who’s in charge",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [silent(FRAUD_ACT, FRAUD_GUIDANCE)],
  check: [],
  cost: [
    {
      from: [
        act("section 199(1)"),
        act("section 199(2)"),
        act("section 199(12)"),
        act("section 199(4)"),
      ],
      kind: "says",
      words: {
        en: "A fine, when an employee commits fraud to benefit the company, and it can’t show it did what was reasonable to prevent it",
      },
    },
  ],
  groups: [
    {
      ...shared,
      id: "everybody",
      isEveryone: true,
      who: { en: "Everybody who works for the company, with more for the riskiest jobs" },
    },
    { ...shared, id: "managers", leads: true, who: { en: "Whoever leads people" } },
  ],
  id: "gb-fraud",
  languages: ["en"],
  lessons: [
    {
      covers: ["the-offense"],
      picture: "stacked coins",
      title: { en: "When the company gains from a lie" },
    },
    { covers: ["kinds"], picture: "receipt", title: { en: "A claim we can’t back up" } },
    { covers: ["pressure"], picture: "stock chart", title: { en: "The target you can’t reach" } },
    {
      covers: ["procedures", "speak-up", "prevention-plan"],
      picture: "megaphone",
      title: { en: "Something looks off: say so" },
    },
    { covers: ["managers"], picture: "ear", title: { en: "If somebody tells you" } },
  ],
  name: { en: "Fraud prevention" },
  needs: [
    { id: "policy", words: { en: "Your rules against fraud" } },
    { id: "reportingChannel", words: { en: "How people raise a concern, without giving a name" } },
    { id: "risks", words: { en: "Where fraud could happen in your company" } },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [TRAINING],
      kind: "says",
      words: {
        en: "Yes. The government doesn’t choose a format. It wants training to match the risk, with more for whoever has the riskiest jobs.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [silent(FRAUD_ACT, FRAUD_GUIDANCE)],
    keeps: [silent(FRAUD_ACT, FRAUD_GUIDANCE)],
  },
  subject: "fraud",
  texts: [FRAUD_ACT, FRAUD_ACT_SIZE, FRAUD_ACT_GROUPS, FRAUD_GUIDANCE],
  who: {
    from: [
      act("section 199(1)"),
      act("section 199(2)"),
      act("section 199(4)"),
      SIZE,
      GROUPS,
      guidance("1.1"),
    ],
    line: [
      {
        words: {
          en: "Companies with two of these: over 250 employees, £36 million in sales, £18 million in assets. Those in a large group too",
        },
      },
    ],
    words: {
      en: "Large companies: in the financial year before the fraud, two of more than 250 employees, more than £36 million in sales and more than £18 million in assets. A group has limits of its own, which count all its companies, and a small company in a large group is in too. Since 1 September 2025, they answer when their people commit fraud to benefit them, unless they did what was reasonable to prevent it.",
    },
  },
};
