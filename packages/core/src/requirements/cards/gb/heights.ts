import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { inBoth } from "./in-both";
import { UNITED_KINGDOM } from "./places";
import { SAFETY_COST, SAFETY_COST_TEXTS } from "./safety-cost";
import { HEIGHTS, HEIGHTS_NORTHERN_IRELAND } from "./texts/work";

const regulation = inBoth(HEIGHTS, HEIGHTS_NORTHERN_IRELAND);
const READ = [HEIGHTS, HEIGHTS_NORTHERN_IRELAND];

export const gbHeights: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: regulation("5", "6(5)(b)"),
      id: "work",
      who: { en: "Somebody who knows the work" },
      words: { en: "Working up high without falling, and using the ladder, platform or harness" },
    },
  ],
  asksMore: silent(...READ),
  before: [silent(...READ)],
  cost: SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [
        {
          countedFrom: "newRole",
          from: regulation("5"),
          kind: "says",
          limits: [],
          words: { en: "Before working there without somebody watching who knows how." },
        },
      ],
      from: regulation("5"),
      holds: [silent(...READ)],
      id: "could-fall",
      lasts: [silent(...READ)],
      starts: [silent(...READ)],
      who: { en: "Whoever works, plans or supervises there" },
    },
  ],
  id: "gb-heights",
  languages: ["en"],
  name: { en: "Working up high" },
  online: [silent(...READ)],
  places: UNITED_KINGDOM,
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "heights",
  texts: [...READ, ...SAFETY_COST_TEXTS],
  who: {
    from: [{ article: "2(1)", text: HEIGHTS.id }, ...regulation("5")],
    leavesOut: [
      {
        from: [
          { article: "2(1)", text: HEIGHTS.id },
          { article: "2(1)", text: HEIGHTS_NORTHERN_IRELAND.id },
        ],
        words: { en: "Going up the building’s own stairs" },
      },
    ],
    words: {
      en: "Every company where somebody works where they could fall and get hurt, however low it is: a stepladder counts. The regulations don’t name a course. They say each person has to know how to do it, or be watched by somebody who does while they learn.",
    },
  },
  work: ["heights"],
});
