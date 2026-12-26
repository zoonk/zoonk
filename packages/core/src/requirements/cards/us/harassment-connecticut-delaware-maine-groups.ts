import { type LawGroup } from "../../requirement-contract";
import { CONNECTICUT, DELAWARE, MAINE } from "./places";
import { CT_HARASSMENT_FAQ, DE_711A, ME_807 } from "./texts/east";

const HOUR = 60;

const connecticut = (article: string) => ({ article, text: CT_HARASSMENT_FAQ.id });
const delaware = (article: string) => ({ article, text: DE_711A.id });
const maine = (article: string) => ({ article, text: ME_807.id });

const WHO_IN_CONNECTICUT = connecticut("Who needs to receive this training?");

const BIG_ENOUGH: LawGroup["reaches"] = [
  { count: { min: 50, of: "inState" }, places: [DELAWARE] },
  { count: { min: 15, of: "inWorkplace" }, places: [MAINE] },
];

const shared = {
  again: [
    {
      for: { places: [CONNECTICUT] },
      from: [connecticut("How often do employers need to provide supplemental training?")],
      kind: "says",
      months: 120,
    },
    {
      for: { places: [DELAWARE] },
      from: [delaware("(g)(2) and (g)(4)(a)")],
      kind: "says",
      months: 24,
    },
    { kind: "silent", read: [ME_807.id] },
  ],
  first: [
    {
      countedFrom: "firstDay",
      for: { places: [CONNECTICUT] },
      from: [WHO_IN_CONNECTICUT],
      kind: "says",
      limits: [{ months: 6 }],
    },
    {
      countedFrom: "firstDay",
      from: [delaware("(g)(2)(a)"), maine("(3)")],
      kind: "says",
      limits: [{ months: 12 }],
    },
  ],
  from: [WHO_IN_CONNECTICUT, delaware("(g) and (g)(6)"), maine("(3)")],
  holds: [{ kind: "notRead" }],
  lasts: [
    { for: { places: [CONNECTICUT] }, from: [WHO_IN_CONNECTICUT], kind: "says", minutes: 2 * HOUR },
    { kind: "silent", read: [DE_711A.id, ME_807.id] },
  ],
  starts: [{ kind: "notRead" }],
} satisfies Partial<LawGroup>;

export const harassmentGroups: LawGroup[] = [
  {
    ...shared,
    id: "everybody",
    isEveryone: true,
    reaches: [{ count: { min: 3, of: "company" }, places: [CONNECTICUT] }, ...BIG_ENOUGH],
    who: { en: "Everybody", es: "Todo el personal" },
  },
  {
    ...shared,
    first: [
      {
        countedFrom: "firstDay",
        for: { places: [CONNECTICUT] },
        from: [WHO_IN_CONNECTICUT],
        kind: "says",
        limits: [{ months: 6 }],
      },
      {
        countedFrom: "newRole",
        for: { places: [DELAWARE] },
        from: [delaware("(g)(4)(a)")],
        kind: "says",
        limits: [{ months: 12 }],
      },
      { countedFrom: "firstDay", from: [maine("(3)")], kind: "says", limits: [{ months: 12 }] },
    ],
    id: "managers",
    leads: true,
    reaches: [{ places: [CONNECTICUT] }, ...BIG_ENOUGH],
    who: { en: "Whoever leads people", es: "Quien tiene gente a cargo" },
  },
];
