import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { ENGLAND_AND_WALES } from "./places";
import { LICENSING_ACT, LICENSING_ACT_QUALIFICATION } from "./texts/food-and-alcohol";

const act = (article: string) => ({ article, text: LICENSING_ACT.id });
const QUALIFICATION = { article: "120(2)", text: LICENSING_ACT_QUALIFICATION.id };

/** Two sections of a long Act, so what they don't say is only not read. */
export const gbAlcoholEnglandAndWales: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "person",
      from: [QUALIFICATION],
      id: "qualification",
      who: { en: "A school that gives a licensing qualification" },
      words: { en: "The qualification for a personal licence" },
    },
    {
      by: "company",
      from: [act("19(2)"), act("19(3)")],
      id: "supervisor",
      todo: { en: "Name who’s in charge of alcohol" },
      words: {
        en: "Somebody with a personal licence named on your premises licence. Each sale has to be made or allowed by somebody with one",
      },
    },
  ],
  asksMore: NOT_READ,
  before: [NOT_READ],
  cost: [NOT_READ],
  groups: [
    {
      again: [NOT_READ],
      first: [
        {
          countedFrom: "newRole",
          from: [act("19(2)")],
          kind: "says",
          limits: [],
          words: { en: "Before you sell any: with nobody who has the licence, you can’t." },
        },
      ],
      from: [act("19(2)"), QUALIFICATION],
      holds: [NOT_READ],
      id: "supervisor",
      lasts: [NOT_READ],
      reaches: [{ does: ["alcohol"] }],
      starts: [NOT_READ],
      who: { en: "Whoever is in charge of alcohol there, with a personal licence" },
    },
  ],
  id: "gb-alcohol-england-and-wales",
  languages: ["en"],
  name: { en: "Selling alcohol in England and Wales" },
  online: [NOT_READ],
  places: ENGLAND_AND_WALES,
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "alcohol",
  texts: [LICENSING_ACT, LICENSING_ACT_QUALIFICATION],
  who: {
    from: [act("19(2)"), act("19(3)")],
    words: {
      en: "Places with a licence to sell alcohol. The parts of the Act we read ask for a trained person in charge, and say nothing of the others who serve. Your own licence may ask for more: read its conditions.",
    },
  },
});
