import { type Requirement } from "../../requirement-contract";
import { GREAT_BRITAIN } from "./places";
import {
  ACAS_DISCRIMINATION,
  ACAS_PREVENTING_DISCRIMINATION,
  ACAS_TIME_LIMITS,
  EASS,
  EQUALITY_ACT,
} from "./texts";

const act = (article: string) => ({ article, text: EQUALITY_ACT.id });
const acas = (article: string) => ({ article, text: ACAS_DISCRIMINATION.id });
const prevention = (article: string) => ({ article, text: ACAS_PREVENTING_DISCRIMINATION.id });

const TRAINING = prevention("Inform and train staff");

export const gbEquality: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [act("section 4"), acas("What discrimination means")],
      id: "who-is-protected",
      words: {
        en: "What the law protects: age, disability, gender reassignment, marriage, pregnancy, race, religion, sex and sexual orientation",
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
        en: "How to complain, no punishing somebody who does, and the 6 months less a day to go to a tribunal",
      },
    },
    {
      by: "lesson",
      for: { roles: ["manager"] },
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
  basis: "defense",
  check: [],
  id: "gb-equality",
  languages: ["en"],
  lessons: [
    { covers: ["who-is-protected"], title: { en: "The nine things the law protects" } },
    { covers: ["discrimination"], title: { en: "The fair rule that isn’t fair" } },
    { covers: ["harassment"], title: { en: "“It was only a joke”" } },
    { covers: ["adjustments"], title: { en: "A small change, and they can do the job" } },
    {
      covers: ["complain", "policy"],
      from: [{ article: "0808 800 0082", text: EASS.id }],
      title: { en: "How to speak up here" },
    },
    { covers: ["managers"], title: { en: "If you lead people" } },
  ],
  name: { en: "Equality and inclusion" },
  needs: [
    { id: "policy", words: { en: "Your policy on equality" } },
    { id: "reportingChannel", words: { en: "How people complain" } },
    { id: "contacts", words: { en: "Two people anybody can turn to" } },
  ],
  notice: [],
  offeredIn: [],
  online: { from: [], words: { en: "Yes. We found no rule on the format." } },
  places: GREAT_BRITAIN,
  proof: {
    keep: [],
    shows: [],
    words: {
      en: "We found no rule on it. If there’s a claim, the company has to show the steps it took: keep the date, what was taught and who took it.",
    },
  },
  subject: "equalTreatment",
  texts: [
    EQUALITY_ACT,
    ACAS_DISCRIMINATION,
    ACAS_PREVENTING_DISCRIMINATION,
    EASS,
    ACAS_TIME_LIMITS,
  ],
  time: { minimum: [], words: { en: "The law sets no hours." } },
  when: {
    again: [{ from: [TRAINING], months: "companySets" }],
    first: [],
    onChange: [],
    words: { en: "The law sets no date. Acas suggests giving it regularly." },
  },
  who: {
    conditions: [],
    from: [act("sections 109 and 217"), TRAINING],
    people: { en: "Everybody, with an extra part for managers" },
    words: {
      en: "Every employer in England, Wales and Scotland. A company answers for what its people do at work, unless it took all reasonable steps to prevent it. Training is one that Acas lists. Northern Ireland has its own law.",
    },
  },
};
