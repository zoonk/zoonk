import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { SCOTLAND_ALCOHOL_ACT, SCOTLAND_ALCOHOL_TRAINING } from "./new-texts";

export const gbAlcoholScotland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [
        { article: "paragraph 6", text: SCOTLAND_ALCOHOL_ACT.id },
        { article: "2 and 3", text: SCOTLAND_ALCOHOL_TRAINING.id },
      ],
      id: "course",
      who: { en: "Somebody with a personal licence, or a qualification Scotland accepts" },
      words: { en: "The law on alcohol, checking age, and saying no" },
    },
    {
      by: "company",
      from: [{ article: "paragraph 6", text: SCOTLAND_ALCOHOL_ACT.id }],
      id: "record",
      todo: { en: "Keep each person’s training record there" },
      words: {
        en: "A training record for each person, in the form the law sets, kept on the premises",
      },
    },
  ],
  asksMore: { kind: "notRead" },
  before: [{ kind: "notRead" }],
  cost: [{ kind: "notRead" }],
  groups: [
    {
      again: [{ kind: "notRead" }],
      first: [
        {
          countedFrom: "newRole",
          from: [{ article: "paragraph 6", text: SCOTLAND_ALCOHOL_ACT.id }],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [{ article: "paragraph 6", text: SCOTLAND_ALCOHOL_ACT.id }],
      holds: [{ kind: "notRead" }],
      id: "them",
      lasts: [
        {
          from: [{ article: "3", text: SCOTLAND_ALCOHOL_TRAINING.id }],
          kind: "says",
          minutes: 120,
        },
      ],
      reaches: [{ does: ["alcohol"] }],
      starts: [{ kind: "notRead" }],
      who: { en: "Whoever sells or serves alcohol without a personal licence" },
    },
  ],
  id: "gb-alcohol-scotland",
  languages: ["en"],
  name: { en: "Selling alcohol in Scotland" },
  online: [{ kind: "notRead" }],
  places: [{ country: "GB", region: "SCT" }],
  proof: {
    keepFor: [{ kind: "notRead" }],
    keeps: [
      {
        fields: [],
        from: [{ article: "paragraph 6", text: SCOTLAND_ALCOHOL_ACT.id }],
        kind: "says",
        words: { en: "A record for each person, in the form the law sets, kept on the premises." },
      },
    ],
  },
  subject: "alcohol",
  texts: [SCOTLAND_ALCOHOL_ACT, SCOTLAND_ALCOHOL_TRAINING],
  who: {
    from: [{ article: "paragraph 6", text: SCOTLAND_ALCOHOL_ACT.id }],
    words: { en: "Bars, restaurants and shops in Scotland that sell alcohol." },
  },
});
