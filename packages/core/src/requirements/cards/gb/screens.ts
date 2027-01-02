import { type Requirement } from "../../requirement-contract";
import { silent } from "../unsaid";
import { GREAT_BRITAIN } from "./places";
import { BRITISH_SAFETY_COST } from "./safety-cost";
import { SAFETY_ACT } from "./texts/safety";
import { HSE_SCREENS, HSE_SCREENS_OVERVIEW, SCREEN_REGULATIONS } from "./texts/screens";

const regulation = (article: string) => ({
  article: `regulation ${article}`,
  text: SCREEN_REGULATIONS.id,
});

const CONTENT = { article: "Training and information", text: HSE_SCREENS.id };
const OVERVIEW = { article: "Overview", text: HSE_SCREENS_OVERVIEW.id };

export const gbScreens: Requirement = {
  asks: [
    {
      by: "lesson",
      from: [regulation("6(1)"), CONTENT],
      id: "posture",
      words: { en: "Sitting well, and setting up your chair and desk" },
    },
    {
      by: "lesson",
      from: [regulation("6(1)"), CONTENT],
      id: "screen",
      words: { en: "Placing the screen and the light so there’s no glare" },
    },
    {
      by: "lesson",
      from: [regulation("4"), CONTENT],
      id: "breaks",
      words: { en: "Short breaks, often, and changing what you’re doing" },
    },
    {
      by: "lesson",
      from: [regulation("2 and 7(1)"), CONTENT],
      id: "check-your-desk",
      words: { en: "Checking your own desk, at work and at home, and reporting a problem" },
    },
    {
      by: "lesson",
      from: [regulation("5 and 7(3)"), CONTENT],
      id: "eye-tests",
      words: { en: "The eye test your company gives you when you ask" },
    },
    {
      by: "company",
      from: [regulation("2"), OVERVIEW],
      id: "assessment",
      todo: { en: "Check each person’s desk" },
      words: { en: "A check of each person’s desk, and fixing what it finds" },
    },
    {
      by: "company",
      from: [regulation("5(1) to (5)")],
      id: "eye-test-offer",
      todo: { en: "Pay for an eye test when asked" },
      words: {
        en: "An eye test for whoever asks, and the glasses when the screen needs special ones",
      },
    },
    {
      by: "company",
      from: [regulation("4")],
      id: "planned-breaks",
      todo: { en: "Plan breaks from the screen" },
      words: { en: "Breaks from the screen, or a change of task, planned into the day" },
    },
  ],
  asksMore: silent(SCREEN_REGULATIONS),
  basis: "law",
  before: [silent(SCREEN_REGULATIONS)],
  check: [],
  cost: BRITISH_SAFETY_COST,
  groups: [
    {
      again: [silent(SCREEN_REGULATIONS)],
      first: [
        {
          countedFrom: "newRole",
          from: [regulation("6(1A)")],
          kind: "says",
          limits: [{ days: 0 }],
        },
      ],
      from: [regulation("1(2)(d) and 6"), OVERVIEW],
      holds: [silent(SCREEN_REGULATIONS)],
      id: "screen-user",
      lasts: [silent(SCREEN_REGULATIONS)],
      starts: [
        {
          from: [regulation("6(2)")],
          kind: "says",
          words: { en: "The person’s desk or setup changes a lot" },
        },
      ],
      who: { en: "Whoever uses a screen every day as a big part of their job" },
    },
  ],
  id: "gb-screens",
  languages: ["en"],
  lessons: [
    { covers: ["posture"], picture: "chair", title: { en: "Set up your chair in two minutes" } },
    {
      covers: ["screen"],
      picture: "open window",
      title: { en: "The screen, the window and your neck" },
    },
    { covers: ["breaks"], picture: "running shoe", title: { en: "Move before it hurts" } },
    {
      covers: ["check-your-desk", "eye-tests", "assessment", "eye-test-offer"],
      picture: "desk",
      title: { en: "Check your desk, here or at home" },
    },
  ],
  name: { en: "Desk and home working" },
  needs: [
    { id: "contacts", words: { en: "Who to tell about a problem with a desk or a pain" } },
    { id: "procedures", words: { en: "How to ask for an eye test" } },
  ],
  notice: [],
  offeredIn: [],
  online: [
    {
      from: [regulation("6(1)")],
      kind: "says",
      words: {
        en: "The rule names no format. It wants training on the desk the person really uses.",
      },
    },
  ],
  places: GREAT_BRITAIN,
  proof: { keepFor: [silent(SCREEN_REGULATIONS)], keeps: [silent(SCREEN_REGULATIONS)] },
  subject: "deskWork",
  texts: [SCREEN_REGULATIONS, HSE_SCREENS, HSE_SCREENS_OVERVIEW, SAFETY_ACT],
  who: {
    from: [regulation("1(4)"), regulation("1(2)(d) and 6"), OVERVIEW],
    words: {
      en: "Every employer in England, Wales and Scotland whose people use screens as a big part of their job, at a desk or at home. A laptop used now and then doesn’t count.",
    },
  },
  work: ["callCenter", "office", "screens"],
};
