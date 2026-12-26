import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { WALES } from "./places";
import { DAY_CARE_WALES } from "./texts/care";

const regulation = (article: string) => ({ article, text: DAY_CARE_WALES.id });

export const gbChildcareWales: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [regulation("29(3)(a)")],
      id: "job",
      who: { en: "Somebody who knows the job" },
      words: { en: "What each person’s job with the children needs" },
    },
    {
      by: "person",
      from: [regulation("24(2)(b)")],
      id: "first-aid",
      who: { en: "A first aid school" },
      words: { en: "First aid, so somebody with the children always holds a qualification" },
    },
  ],
  asksMore: NOT_READ,
  before: [silent(DAY_CARE_WALES)],
  cost: [
    {
      from: [regulation("19")],
      kind: "says",
      words: { en: "A fine, without a reasonable excuse" },
    },
  ],
  groups: [
    {
      again: [
        {
          from: [regulation("9(3)")],
          kind: "says",
          months: "companySets",
          words: {
            en: "“From time to time”, for a childminder or one person running day care. For the others, the law doesn’t say.",
          },
        },
      ],
      first: [silent(DAY_CARE_WALES)],
      from: [regulation("29(3)(a)")],
      holds: [silent(DAY_CARE_WALES)],
      id: "child-carers",
      lasts: [silent(DAY_CARE_WALES)],
      starts: [silent(DAY_CARE_WALES)],
      who: { en: "Whoever looks after the children" },
    },
  ],
  id: "gb-childcare-wales",
  languages: ["en"],
  name: { en: "Looking after children in Wales" },
  online: [silent(DAY_CARE_WALES)],
  places: [WALES],
  proof: { keepFor: [silent(DAY_CARE_WALES)], keeps: [silent(DAY_CARE_WALES)] },
  subject: "childcare",
  texts: [DAY_CARE_WALES],
  who: {
    from: [regulation("29(3)(a)")],
    line: [{ words: { en: "Childminders and day care that have to register" } }],
    words: {
      en: "In Wales, childminders and day care that have to register. The government’s standards for them may ask for more, and we haven’t read those.",
    },
  },
  work: ["children"],
});
