import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { NORTHERN_IRELAND } from "./places";
import { SAFETY_NORTHERN_IRELAND } from "./texts/safety";

const RULE = [{ article: "regulation 13", text: SAFETY_NORTHERN_IRELAND.id }];

/** The page with its standards for day care didn't open on 26 December 2026. */
export const gbChildcareNorthernIreland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: RULE,
      id: "job",
      who: { en: "Somebody who knows the job" },
      words: { en: "What each person’s job with the children needs" },
    },
  ],
  asksMore: NOT_READ,
  basis: "maybe",
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [NOT_READ],
      first: [NOT_READ],
      from: RULE,
      holds: [NOT_READ],
      id: "child-carers",
      lasts: [NOT_READ],
      starts: [NOT_READ],
      who: { en: "Whoever looks after the children" },
    },
  ],
  id: "gb-childcare-northern-ireland",
  languages: ["en"],
  name: { en: "Looking after children in Northern Ireland" },
  online: [NOT_READ],
  places: [NORTHERN_IRELAND],
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "childcare",
  texts: [SAFETY_NORTHERN_IRELAND],
  who: {
    from: RULE,
    line: [{ words: { en: "Childminders and day care" } }],
    words: {
      en: "Northern Ireland has its own standards for childminders and day care, and we couldn’t open them. Ask the social services trust that registers you what training they want. The general rule on safety training holds meanwhile.",
    },
  },
  work: ["children"],
});
