import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { MONEY_LAUNDERING } from "./new-texts";
import { UNITED_KINGDOM } from "./places";

export const gbMoneyLaundering: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [{ article: "24(1)", text: MONEY_LAUNDERING.id }],
      id: "course",
      words: { en: "The law on money laundering, noticing a suspicious deal, and what to do then" },
    },
    {
      by: "company",
      from: [{ article: "24(1)(b)", text: MONEY_LAUNDERING.id }],
      id: "record",
      todo: { en: "Write down the training you gave" },
      words: { en: "A written record of the training you gave" },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [
        {
          from: [{ article: "24(1)", text: MONEY_LAUNDERING.id }],
          kind: "says",
          months: "companySets",
        },
      ],
      first: [{ kind: "notRead" }],
      from: [{ article: "24(1)", text: MONEY_LAUNDERING.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [{ kind: "notRead" }],
      reaches: [{ does: ["accountsOrHomes"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever deals with clients’ business" },
    },
  ],
  id: "gb-money-laundering",
  languages: ["en"],
  name: { en: "Money laundering" },
  online: [{ kind: "notRead" }],
  places: UNITED_KINGDOM,
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: [],
        from: [{ article: "24(1)(b)", text: MONEY_LAUNDERING.id }],
        kind: "says",
        words: { en: "A written record of what you did and the training you gave." },
      },
    ],
  },
  subject: "moneyLaundering",
  texts: [MONEY_LAUNDERING],
  who: {
    from: [{ article: "24(1)", text: MONEY_LAUNDERING.id }],
    words: { en: "Accountants, tax advisers, estate agents and others the regulations name." },
  },
});
