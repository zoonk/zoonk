import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { UNITED_KINGDOM } from "./places";
import { MONEY_LAUNDERING, MONEY_LAUNDERING_OFFENCE, MONEY_LAUNDERING_WHO } from "./texts/crime";

const regulation = (article: string) => ({ article, text: MONEY_LAUNDERING.id });

export const gbMoneyLaundering: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [regulation("24(1)(a)")],
      id: "course",
      words: {
        en: "The law on money laundering and on paying for terrorism or weapons of mass destruction, noticing when something looks wrong, and what to do then",
      },
    },
    {
      by: "lesson",
      from: [regulation("24(1)(a)")],
      id: "data",
      words: { en: "Data protection, as far as it touches the checks on clients" },
    },
    {
      by: "company",
      from: [regulation("24(1)(b)")],
      id: "record",
      keptAs: "record",
      todo: { en: "Write down the training you gave" },
      words: { en: "A written record of the training you gave" },
    },
  ],
  asksMore: silent(MONEY_LAUNDERING),
  before: [silent(MONEY_LAUNDERING)],
  cost: [
    {
      from: [{ article: "86(1)", text: MONEY_LAUNDERING_OFFENCE.id }],
      kind: "says",
      words: { en: "A fine, up to 2 years in prison, or both" },
    },
  ],
  groups: [
    {
      again: [
        {
          from: [regulation("24(1)(a)")],
          kind: "says",
          months: "companySets",
          words: { en: "“Regularly”, says the law, with no number." },
        },
      ],
      first: [silent(MONEY_LAUNDERING)],
      from: [regulation("24(1)(a)"), regulation("24(2)")],
      holds: [silent(MONEY_LAUNDERING)],
      id: "clients",
      lasts: [silent(MONEY_LAUNDERING)],
      reaches: [{ does: ["accountsOrHomes"] }],
      starts: [silent(MONEY_LAUNDERING)],
      who: {
        en: "Whoever deals with clients’ business, checks that you follow these rules or could notice something wrong, agents too",
      },
    },
  ],
  id: "gb-money-laundering",
  languages: ["en"],
  name: { en: "Money laundering" },
  online: [silent(MONEY_LAUNDERING)],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [NOT_READ],
    keeps: [
      {
        fields: [],
        from: [regulation("24(1)(b)")],
        kind: "says",
        words: { en: "A written record of what you did and the training you gave." },
      },
    ],
  },
  subject: "moneyLaundering",
  texts: [MONEY_LAUNDERING, MONEY_LAUNDERING_WHO, MONEY_LAUNDERING_OFFENCE],
  who: {
    from: [{ article: "8(2)", text: MONEY_LAUNDERING_WHO.id }],
    words: {
      en: "Accountants, tax advisers and lawyers who work for clients, estate and letting agents, casinos and others the regulations name.",
    },
  },
});
