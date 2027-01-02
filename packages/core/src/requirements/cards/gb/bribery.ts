import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { UNITED_KINGDOM } from "./places";
import { BRIBERY_ACT, BRIBERY_GUIDANCE } from "./texts/crime";

const act = (article: string) => ({ article, text: BRIBERY_ACT.id });
const guidance = (article: string) => ({ article, text: BRIBERY_GUIDANCE.id });

const TRAINING = guidance("5.5 and 5.6");

export const gbBribery: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [act("sections 1 and 2"), TRAINING],
      id: "what-it-is",
      words: { en: "What a bribe is: offering one, giving one, asking for one or taking one" },
    },
    {
      by: "lesson",
      from: [guidance("paragraph 26"), guidance("5.3")],
      id: "gifts",
      words: { en: "Gifts, meals and events: when they’re fine and when they aren’t" },
    },
    {
      by: "lesson",
      from: [act("section 6"), guidance("paragraph 45")],
      id: "officials",
      words: { en: "Foreign officials, and small payments to speed something up" },
    },
    {
      by: "lesson",
      from: [act("section 7"), guidance("Principle 4")],
      id: "others",
      words: { en: "Agents, partners and suppliers who act for your company" },
    },
    {
      by: "lesson",
      from: [TRAINING, guidance("5.3")],
      id: "speak-up",
      words: { en: "What your company’s rules say, and how to speak up" },
    },
    {
      by: "company",
      from: [act("section 7(2)"), guidance("Principle 1"), guidance("Principle 2")],
      id: "procedures",
      todo: { en: "Set rules against bribery" },
      words: { en: "Rules that match your risk, backed by whoever runs the company" },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [silent(BRIBERY_ACT)],
  check: [],
  cost: [
    {
      from: [act("sections 1 and 2"), act("section 7"), act("section 7(2)"), act("section 11(3)")],
      kind: "says",
      words: {
        en: "A fine, when somebody working for the company offers or pays a bribe to win business or an advantage, and it had no good enough ways to prevent it",
      },
    },
  ],
  groups: [
    {
      again: [
        {
          from: [TRAINING],
          kind: "says",
          months: "companySets",
          words: {
            en: "The law sets no date. The government suggests it when somebody joins, and then as something that keeps going.",
          },
        },
      ],
      first: [silent(BRIBERY_ACT)],
      from: [act("section 7"), TRAINING],
      holds: [silent(BRIBERY_ACT)],
      id: "everybody",
      isEveryone: true,
      lasts: [silent(BRIBERY_ACT)],
      starts: [silent(BRIBERY_ACT)],
      who: { en: "Everybody, with more for whoever buys, sells or works in riskier countries" },
    },
  ],
  id: "gb-bribery",
  languages: ["en"],
  lessons: [
    {
      covers: ["what-it-is"],
      picture: "banknote",
      title: { en: "A favour with strings attached" },
    },
    { covers: ["gifts"], picture: "movie ticket", title: { en: "Two tickets to the final" } },
    {
      covers: ["officials"],
      picture: "stacked coins",
      title: { en: "“A little something to speed it up”" },
    },
    { covers: ["others"], picture: "handshake", title: { en: "The agent who gets things done" } },
    {
      covers: ["speak-up", "procedures"],
      picture: "speech bubble",
      title: { en: "Ask before you accept" },
    },
  ],
  name: { en: "Bribery and gifts" },
  needs: [
    { id: "policy", words: { en: "Your rules on gifts, meals and events, with the limits" } },
    { id: "reportingChannel", words: { en: "How people raise a concern" } },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [guidance("5.8")],
      kind: "says",
      words: {
        en: "Yes. The government accepts online training, as long as people come out knowing what the rules mean for them.",
      },
    },
  ],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(BRIBERY_ACT)], keeps: [silent(BRIBERY_ACT)] },
  subject: "corruption",
  texts: [BRIBERY_ACT, BRIBERY_GUIDANCE],
  who: {
    from: [act("sections 1 and 2"), act("section 7"), act("section 7(2)"), TRAINING],
    words: {
      en: "Every company or partnership that does business in the United Kingdom, of any size. It answers for a bribe offered or paid for it unless it had good enough ways to prevent one. Training that matches your risk is one of them.",
    },
  },
};
