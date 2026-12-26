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
  id: "gb-money-laundering",
  languages: ["en"],
  name: { en: "Money laundering" },

  places: UNITED_KINGDOM,
  proof: { words: { en: "A written record of what you did and the training you gave." } },
  subject: "moneyLaundering",
  texts: [MONEY_LAUNDERING],

  when: { words: { en: "Regularly. The regulations don’t say how often." } },
  who: {
    conditions: [{ work: ["accountsOrHomes"] }],
    from: [{ article: "24(1)", text: MONEY_LAUNDERING.id }],
    people: { en: "Whoever deals with clients’ business" },
    words: { en: "Accountants, tax advisers, estate agents and others the regulations name." },
  },
});
