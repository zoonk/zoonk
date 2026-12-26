import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ, silent } from "../unsaid";
import { NORTHERN_IRELAND } from "./places";
import { DAY_CARE_NORTHERN_IRELAND } from "./texts/care";

const standard = (article: string) => ({ article, text: DAY_CARE_NORTHERN_IRELAND.id });

export const gbChildcareNorthernIreland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [standard("safeguarding")],
      id: "safeguarding",
      words: { en: "Protecting children from harm" },
    },
    {
      by: "person",
      from: [standard("first aid")],
      id: "first-aid",
      who: { en: "A first aid school" },
      words: { en: "First aid for children, so somebody who knows it is always there" },
    },
    {
      by: "company",
      from: [standard("induction")],
      id: "induction",
      todo: { en: "Plan the first month of new staff" },
      words: { en: "An induction for new staff" },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [
        {
          from: [standard("safeguarding")],
          kind: "says",
          months: 36,
          words: { en: "For protecting children from harm." },
        },
      ],
      first: [
        {
          countedFrom: "firstDay",
          from: [standard("induction")],
          kind: "says",
          limits: [{ months: 1 }],
          words: { en: "For the induction." },
        },
      ],
      from: [standard("safeguarding"), standard("first aid")],
      holds: [silent(DAY_CARE_NORTHERN_IRELAND)],
      id: "child-carers",
      lasts: [silent(DAY_CARE_NORTHERN_IRELAND)],
      starts: [silent(DAY_CARE_NORTHERN_IRELAND)],
      who: { en: "Whoever looks after the children" },
    },
  ],
  id: "gb-childcare-northern-ireland",
  languages: ["en"],
  name: { en: "Looking after children in Northern Ireland" },
  online: [silent(DAY_CARE_NORTHERN_IRELAND)],
  places: [NORTHERN_IRELAND],
  proof: {
    keepFor: [silent(DAY_CARE_NORTHERN_IRELAND)],
    keeps: [
      {
        fields: ["date", "personName"],
        from: [standard("records")],
        kind: "says",
        words: { en: "Each training, its date and who was there." },
      },
    ],
  },
  subject: "childcare",
  texts: [DAY_CARE_NORTHERN_IRELAND],
  who: {
    from: [standard("who")],
    line: [{ words: { en: "Childminders and day care" } }],
    words: {
      en: "Childminders and day care that register with a health trust in Northern Ireland. These are its minimum standards, and your trust may ask for more.",
    },
  },
  work: ["children"],
});
