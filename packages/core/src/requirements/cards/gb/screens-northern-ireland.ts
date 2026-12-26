import { type LawWithoutCourse } from "../../requirement-contract";
import { describeLaw } from "../law-without-course";
import { silent } from "../unsaid";
import { NORTHERN_IRELAND } from "./places";
import { NORTHERN_IRISH_SAFETY_COST } from "./safety-cost";
import { SAFETY_ORDER_NORTHERN_IRELAND } from "./texts/safety";
import {
  HSENI_SCREENS,
  SCREENS_NORTHERN_IRELAND,
  SCREENS_NORTHERN_IRELAND_CHANGE,
} from "./texts/screens";

const regulation = (number: string) => ({
  article: `regulation ${number}`,
  text: SCREENS_NORTHERN_IRELAND.id,
});

const agency = (article: string) => ({ article, text: HSENI_SCREENS.id });
const NOW = { article: "regulation 3(d)", text: SCREENS_NORTHERN_IRELAND_CHANGE.id };
const READ = [SCREENS_NORTHERN_IRELAND, SCREENS_NORTHERN_IRELAND_CHANGE];

export const gbScreensNorthernIreland: LawWithoutCourse = describeLaw({
  asks: [
    {
      by: "lesson",
      from: [NOW, regulation("9(1)"), agency("DSE training")],
      id: "course",
      words: {
        en: "Setting up the desk and the screen, taking breaks, avoiding pain and tired eyes, and asking for an eye test",
      },
    },
    {
      by: "company",
      from: [agency("analyse workstations")],
      id: "assessment",
      todo: { en: "Check each person’s desk" },
      words: { en: "A check of each person’s desk, at home too, and fixing what it finds" },
    },
    {
      by: "company",
      from: [agency("eye tests")],
      id: "eye-test-offer",
      todo: { en: "Pay for an eye test when asked" },
      words: {
        en: "An eye test for whoever asks, and the glasses when the screen needs special ones",
      },
    },
    {
      by: "company",
      from: [regulation("6")],
      id: "planned-breaks",
      todo: { en: "Plan breaks from the screen" },
      words: { en: "Breaks from the screen, or a change of task, planned into the day" },
    },
  ],
  asksMore: silent(...READ),
  before: [silent(...READ)],
  cost: NORTHERN_IRISH_SAFETY_COST,
  groups: [
    {
      again: [silent(...READ)],
      first: [
        {
          countedFrom: "newRole",
          from: [NOW],
          kind: "says",
          limits: [{ days: 0 }],
          words: { en: "Before they start working on one every day." },
        },
      ],
      from: [NOW, agency("What must I do as an employer?")],
      holds: [silent(...READ)],
      id: "screen-user",
      lasts: [silent(...READ)],
      reaches: [{ does: ["office", "callCenter", "dailyScreens"] }],
      starts: [
        {
          from: [regulation("8(2)")],
          kind: "says",
          words: { en: "The person’s desk or setup changes a lot" },
        },
      ],
      who: { en: "Whoever uses a screen every day as a big part of their job" },
    },
  ],
  id: "gb-screens-northern-ireland",
  languages: ["en"],
  name: { en: "Working on a screen in Northern Ireland" },
  online: [silent(...READ)],
  places: [NORTHERN_IRELAND],
  proof: { keepFor: [silent(...READ)], keeps: [silent(...READ)] },
  subject: "deskWork",
  texts: [
    SCREENS_NORTHERN_IRELAND,
    SCREENS_NORTHERN_IRELAND_CHANGE,
    HSENI_SCREENS,
    SAFETY_ORDER_NORTHERN_IRELAND,
  ],
  who: {
    from: [NOW, agency("What must I do as an employer?")],
    words: {
      en: "Every company in Northern Ireland whose people use screens as a big part of their job, at a desk or at home. A till doesn’t count, nor a laptop used now and then.",
    },
  },
});
