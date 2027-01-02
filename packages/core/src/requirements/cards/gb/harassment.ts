import { type LawGroup, type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { GREAT_BRITAIN } from "./places";
import {
  ACAS_SEXUAL_HARASSMENT,
  ACAS_TIME_LIMITS,
  EASS,
  EQUALITY_ACT,
  HARASSMENT_GUIDANCE,
} from "./texts/equality";

const act = (article: string) => ({ article, text: EQUALITY_ACT.id });
const acas = (article: string) => ({ article, text: ACAS_SEXUAL_HARASSMENT.id });
const guidance = (article: string) => ({ article, text: HARASSMENT_GUIDANCE.id });

const time = { article: "after 1 October 2026", text: ACAS_TIME_LIMITS.id };

const TRAINING = acas("Inform and train workers");

const shared = {
  again: [
    {
      from: [TRAINING],
      kind: "says",
      months: "companySets",
      words: {
        en: "The law sets no date. Acas suggests starting when somebody joins, and reviewing the training regularly.",
      },
    },
  ],
  first: [silent(EQUALITY_ACT)],
  from: [act("sections 40A, 109 and 124A"), TRAINING, guidance("Where these changes apply")],
  holds: [silent(EQUALITY_ACT, ACAS_SEXUAL_HARASSMENT)],
  lasts: [silent(EQUALITY_ACT)],
  starts: [silent(EQUALITY_ACT, ACAS_SEXUAL_HARASSMENT)],
} satisfies Partial<LawGroup>;

export const gbHarassment: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [TRAINING, act("section 26")],
      id: "what-it-is",
      words: {
        en: "What harassment is and how to recognise it: sexual, or about age, disability, gender reassignment, race, religion or belief, sex or sexual orientation",
      },
    },
    {
      by: "lesson",
      from: [act("section 40(1A) to (1C)"), guidance("Key changes")],
      id: "customers",
      words: { en: "Harassment by customers, clients and others from outside" },
    },
    {
      by: "lesson",
      from: [acas("Create the right culture"), acas("Encourage workers to report"), time],
      id: "report",
      words: {
        en: "How to report it, to more than one person, without being punished for it. The first step to a tribunal: telling Acas within 6 months less a day, for what happened since 1 October 2026",
      },
    },
    {
      by: "lesson",
      for: { groups: ["managers"] },
      from: [TRAINING],
      id: "managers",
      words: { en: "For managers: seeing where the risk is, and lowering it" },
    },
    {
      by: "company",
      from: [acas("Considering risks"), act("section 40A(1)")],
      id: "risks",
      todo: { en: "Look at where it could happen" },
      words: { en: "A look at where it could happen in your company, reviewed regularly" },
    },
    {
      by: "company",
      from: [acas("Have the right policies and procedures")],
      id: "policy",
      todo: { en: "Write your policy" },
      words: { en: "Your policy, and a fair way to handle a complaint" },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [silent(EQUALITY_ACT, ACAS_SEXUAL_HARASSMENT)],
  check: [],
  cost: [
    {
      from: [act("section 109"), act("section 124A")],
      kind: "says",
      words: {
        en: "The company answers for what its people do at work, unless it took all reasonable steps to prevent it. A tribunal can add up to 25% to what it pays for sexual harassment it should have done more to prevent",
      },
    },
  ],
  groups: [
    {
      ...shared,
      id: "everybody",
      isEveryone: true,
      who: { en: "Everybody, with an extra part for managers" },
    },
    { ...shared, id: "managers", leads: true, who: { en: "Whoever leads people" } },
  ],
  id: "gb-harassment",
  languages: ["en"],
  lessons: [
    {
      covers: ["what-it-is"],
      picture: "magnifying glass",
      title: { en: "What harassment is, and what it isn’t" },
    },
    {
      covers: ["what-it-is"],
      picture: "smartphone",
      title: { en: "Banter, messages and work socials" },
    },
    {
      covers: ["customers"],
      picture: "storefront",
      title: { en: "The customer isn’t always right" },
    },
    {
      covers: ["report", "policy"],
      from: [{ article: "0808 800 0082", text: EASS.id }],
      picture: "megaphone",
      title: { en: "How to report it here" },
    },
    { covers: ["managers", "risks"], picture: "compass rose", title: { en: "If you lead people" } },
  ],
  name: { en: "Harassment at work, customers included" },
  needs: [
    { id: "policy", words: { en: "Your policy on harassment" } },
    { id: "reportingChannel", words: { en: "How people report it" } },
    { id: "contacts", words: { en: "Two people anybody can turn to" } },
    { id: "risks", words: { en: "Where your people meet customers, alone or late" } },
  ],
  notice: [],
  offeredIn: [],
  online: [silent(EQUALITY_ACT)],
  places: GREAT_BRITAIN,
  proof: { keepFor: [silent(EQUALITY_ACT)], keeps: [silent(EQUALITY_ACT)] },
  subject: "harassment",
  texts: [EQUALITY_ACT, ACAS_SEXUAL_HARASSMENT, HARASSMENT_GUIDANCE, EASS, ACAS_TIME_LIMITS],
  who: {
    from: [
      act("sections 40A, 109 and 124A"),
      TRAINING,
      guidance("Where these changes apply"),
      guidance("What's changing"),
    ],
    words: {
      en: "Every employer in England, Wales and Scotland. Since 30 October 2026, they have to take all reasonable steps to prevent sexual harassment, and any harassment by customers or others from outside. Training is one of the steps Acas lists. Northern Ireland has its own law.",
    },
  },
};
