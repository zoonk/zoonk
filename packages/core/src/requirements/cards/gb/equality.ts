import { type LawGroup, type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { GREAT_BRITAIN } from "./places";
import {
  ACAS_DISCRIMINATION,
  ACAS_PREVENTING_DISCRIMINATION,
  ACAS_TIME_LIMITS,
  EASS,
  EQUALITY_ACT,
} from "./texts/equality";

const act = (article: string) => ({ article, text: EQUALITY_ACT.id });
const acas = (article: string) => ({ article, text: ACAS_DISCRIMINATION.id });
const prevention = (article: string) => ({ article, text: ACAS_PREVENTING_DISCRIMINATION.id });

const TRAINING = prevention("Inform and train staff");

const shared = {
  again: [
    {
      from: [TRAINING],
      kind: "says",
      months: "companySets",
      words: { en: "The law sets no date. Acas suggests giving it regularly." },
    },
  ],
  first: [silent(EQUALITY_ACT)],
  from: [act("sections 109 and 217"), TRAINING],
  holds: [silent(EQUALITY_ACT, ACAS_PREVENTING_DISCRIMINATION)],
  lasts: [silent(EQUALITY_ACT)],
  starts: [silent(EQUALITY_ACT, ACAS_PREVENTING_DISCRIMINATION)],
} satisfies Partial<LawGroup>;

export const gbEquality: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [act("section 4"), acas("What discrimination means")],
      id: "who-is-protected",
      words: {
        en: "What the law protects: age, disability, gender reassignment, marriage and civil partnership, pregnancy and maternity, race, religion or belief, sex and sexual orientation",
      },
    },
    {
      by: "lesson",
      from: [act("sections 13 and 19"), acas("Types of discrimination")],
      id: "discrimination",
      words: { en: "Treating somebody worse, and rules that look fair and aren’t" },
    },
    {
      by: "lesson",
      from: [act("section 26"), acas("Types of discrimination")],
      id: "harassment",
      words: { en: "Harassment, and why “it was a joke” doesn’t settle it" },
    },
    {
      by: "lesson",
      from: [act("section 20")],
      id: "adjustments",
      words: { en: "Changes that let a disabled colleague do their job" },
    },
    {
      by: "lesson",
      from: [
        act("section 27"),
        prevention("Steps to prevent discrimination"),
        { article: "after 1 October 2026", text: ACAS_TIME_LIMITS.id },
      ],
      id: "complain",
      words: {
        en: "How to complain, and no punishing somebody who does. The first step to a tribunal: telling Acas within 6 months less a day, for what happened since 1 October 2026",
      },
    },
    {
      by: "lesson",
      for: { groups: ["managers"] },
      from: [TRAINING],
      id: "managers",
      words: { en: "For managers: noticing discrimination and dealing with a complaint" },
    },
    {
      by: "company",
      from: [prevention("Put policies and procedures in place")],
      id: "policy",
      todo: { en: "Keep your policies up to date" },
      words: { en: "Your policies kept up to date, and a fair way to handle a complaint" },
    },
  ],
  asksMore: { kind: "notRead" },
  basis: "defense",
  before: [silent(EQUALITY_ACT, ACAS_PREVENTING_DISCRIMINATION)],
  check: [],
  cost: [
    {
      from: [act("section 109"), act("section 119(4)")],
      kind: "says",
      words: {
        en: "The company answers for what its people do at work, and can have to pay for the harm, hurt feelings too",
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
  id: "gb-equality",
  languages: ["en"],
  lessons: [
    {
      covers: ["who-is-protected"],
      picture: "shield",
      title: { en: "The nine things the law protects" },
    },
    {
      covers: ["discrimination"],
      picture: "balance scale",
      title: { en: "The fair rule that isn’t fair" },
    },
    { covers: ["harassment"], picture: "speech bubble", title: { en: "“It was only a joke”" } },
    {
      covers: ["adjustments"],
      picture: "wheelchair symbol",
      title: { en: "A small change, and they can do the job" },
    },
    {
      covers: ["complain", "policy"],
      from: [{ article: "0808 800 0082", text: EASS.id }],
      picture: "megaphone",
      title: { en: "How to speak up here" },
    },
    { covers: ["managers"], picture: "compass rose", title: { en: "If you lead people" } },
  ],
  name: { en: "Equality and inclusion" },
  needs: [
    { id: "policy", words: { en: "Your policy on equality" } },
    { id: "reportingChannel", words: { en: "How people complain" } },
    { id: "contacts", words: { en: "Two people anybody can turn to" } },
  ],
  notice: [],
  offeredIn: [],
  online: [silent(EQUALITY_ACT)],
  places: GREAT_BRITAIN,
  proof: { keepFor: [silent(EQUALITY_ACT)], keeps: [silent(EQUALITY_ACT)] },
  subject: "equalTreatment",
  texts: [
    EQUALITY_ACT,
    ACAS_DISCRIMINATION,
    ACAS_PREVENTING_DISCRIMINATION,
    EASS,
    ACAS_TIME_LIMITS,
  ],
  who: {
    from: [act("sections 109 and 217"), TRAINING],
    words: {
      en: "Every employer in England, Wales and Scotland. A company answers for what its people do at work, unless it took all reasonable steps to prevent it. Training is one that Acas lists. Northern Ireland has its own law.",
    },
  },
};
