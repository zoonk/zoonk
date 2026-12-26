import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { NOT_READ } from "../unsaid";
import { NORTHERN_IRELAND } from "./places";
import {
  FAIR_EMPLOYMENT_NORTHERN_IRELAND,
  SEX_DISCRIMINATION_NORTHERN_IRELAND,
} from "./texts/equality";

const sex = (article: string) => ({ article, text: SEX_DISCRIMINATION_NORTHERN_IRELAND.id });
const RELIGION = { article: "36(4)", text: FAIR_EMPLOYMENT_NORTHERN_IRELAND.id };

export const gbEqualityNorthernIreland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [sex("42(3)"), RELIGION],
      id: "course",
      words: { en: "What discrimination and harassment are, and how to report them" },
    },
    {
      by: "company",
      from: [sex("42(3)"), RELIGION],
      id: "steps",
      todo: { en: "Write what you do to prevent it" },
      words: { en: "What you do so that nobody discriminates or harasses there" },
    },
  ],
  asksMore: NOT_READ,
  basis: "defense",
  before: [NOT_READ],
  cost: [
    {
      from: [sex("42(1)"), sex("42(3)")],
      kind: "says",
      words: {
        en: "The company answers for what its people do at work, even when it didn’t know, unless it did what it reasonably could to prevent it",
      },
    },
  ],
  groups: [
    {
      again: [NOT_READ],
      first: [NOT_READ],
      from: [sex("42(1)"), sex("42(3)"), RELIGION],
      holds: [NOT_READ],
      id: "everybody",
      isEveryone: true,
      lasts: [NOT_READ],
      reaches: [],
      starts: [NOT_READ],
      who: { en: "Everybody" },
    },
  ],
  id: "gb-equality-northern-ireland",
  languages: ["en"],
  name: { en: "Equality and harassment in Northern Ireland" },
  online: [NOT_READ],
  places: [NORTHERN_IRELAND],
  proof: { keepFor: [NOT_READ], keeps: [NOT_READ] },
  subject: "equalTreatment",
  texts: [SEX_DISCRIMINATION_NORTHERN_IRELAND, FAIR_EMPLOYMENT_NORTHERN_IRELAND],
  who: {
    from: [sex("42(1)"), sex("42(3)"), RELIGION],
    words: {
      en: "Every employer in Northern Ireland, whose laws on equality are its own. We read the ones on sex, religion and politics, where training is one way to show you did what you could. There are others, on race, disability, age and sexual orientation, which we haven’t read.",
    },
  },
});
