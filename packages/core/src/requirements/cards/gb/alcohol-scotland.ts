import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { SCOTLAND } from "./places";
import {
  SCOTLAND_ALCOHOL_ACT,
  SCOTLAND_ALCOHOL_OFFENCE,
  SCOTLAND_ALCOHOL_TRAINING,
  SCOTLAND_LICENCE_HOLDERS,
} from "./texts/food-and-alcohol";

const act = (article: string) => ({ article, text: SCOTLAND_ALCOHOL_ACT.id });
const training = (article: string) => ({ article, text: SCOTLAND_ALCOHOL_TRAINING.id });
const holders = (article: string) => ({ article, text: SCOTLAND_LICENCE_HOLDERS.id });

export const gbAlcoholScotland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      for: { groups: ["servers"] },
      from: [act("paragraph 6(1)"), training("2"), training("3"), training("schedule")],
      id: "course",
      who: { en: "Somebody with a personal licence, or a qualification Scotland accepts" },
      words: {
        en: "The law on alcohol, checking age, saying no, units, calming people down, and the rest of the list in the rules",
      },
    },
    {
      by: "company",
      for: { groups: ["servers"] },
      from: [act("paragraph 6(2A)")],
      id: "record",
      todo: { en: "Keep each person’s training record there" },
      words: {
        en: "A training record for each person without a personal licence, on the form the law sets, kept there",
      },
    },
  ],
  asksMore: silent(SCOTLAND_ALCOHOL_TRAINING),
  before: [silent(SCOTLAND_ALCOHOL_TRAINING)],
  cost: [
    {
      from: [{ article: "1", text: SCOTLAND_ALCOHOL_OFFENCE.id }],
      kind: "says",
      words: {
        en: "Selling outside what your licence allows: a fine of up to £20,000, up to 6 months in prison, or both",
      },
    },
  ],
  groups: [
    {
      again: [silent(SCOTLAND_ALCOHOL_TRAINING)],
      first: [
        {
          countedFrom: "newRole",
          from: [act("paragraph 6(1)")],
          kind: "says",
          limits: [{ days: 0 }],
          words: { en: "Before they sell or serve any." },
        },
      ],
      from: [act("paragraph 6(1)"), act("paragraph 6(2)")],
      holds: [silent(SCOTLAND_ALCOHOL_TRAINING)],
      id: "servers",
      lasts: [{ from: [training("3")], kind: "says", minutes: 120 }],
      reaches: [{ does: ["alcohol"] }],
      starts: [silent(SCOTLAND_ALCOHOL_TRAINING)],
      who: { en: "Whoever sells or serves alcohol without a personal licence, paid or not" },
    },
    {
      /** Five years, counted from the day the licence was issued, which only `first` can say for now. */
      again: [NOT_READ],
      first: [
        {
          countedFrom: "event",
          from: [holders("87(1)"), holders("87(3)")],
          kind: "says",
          limits: [],
          words: {
            en: "Within every 5 years from the day the licence was issued. The Licensing Board has to get the proof no later than 3 months after those 5 years, or it takes the licence away",
          },
        },
      ],
      from: [holders("87(1)")],
      holds: [silent(SCOTLAND_LICENCE_HOLDERS)],
      id: "licence-holders",
      lasts: [silent(SCOTLAND_LICENCE_HOLDERS)],
      reaches: [{ does: ["alcohol"] }],
      starts: [silent(SCOTLAND_LICENCE_HOLDERS)],
      who: { en: "Whoever has a personal licence" },
    },
  ],
  id: "gb-alcohol-scotland",
  languages: ["en"],
  name: { en: "Selling alcohol in Scotland" },
  online: [
    {
      from: [training("2")],
      kind: "says",
      words: {
        en: "Not on its own. Somebody with a personal licence, or a qualification Scotland accepts, has to give it.",
      },
    },
  ],
  places: [SCOTLAND],
  proof: {
    keepFor: [silent(SCOTLAND_ALCOHOL_ACT)],
    keeps: [
      {
        fields: [],
        from: [act("paragraph 6(2A)")],
        kind: "says",
        words: {
          en: "A record for each person without a personal licence, on the form the law sets, kept there whenever they work.",
        },
      },
    ],
  },
  subject: "alcohol",
  texts: [
    SCOTLAND_ALCOHOL_ACT,
    SCOTLAND_ALCOHOL_TRAINING,
    SCOTLAND_LICENCE_HOLDERS,
    SCOTLAND_ALCOHOL_OFFENCE,
  ],
  who: {
    from: [act("paragraph 6(1)"), act("paragraph 6(2)")],
    words: { en: "Bars, restaurants, shops and others in Scotland that sell alcohol." },
  },
});
