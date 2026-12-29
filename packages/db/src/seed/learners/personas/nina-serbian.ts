import { en } from "../../_utils/localize";
import { serbianCourse } from "../../library/serbian/serbian-course";
import { type SeedLearner } from "../types";
import { ninaLanguageHistory } from "./nina-language-history";

/**
 * An English speaker starting Serbian who never chose a script, on the last lesson of the first
 * chapter: a lesson a day, so the words of each came due the day after it.
 */
export const ninaSerbian: SeedLearner = {
  attempts: [],
  brainPower: 240,
  email: "v2-serbian@zoonk.test",
  goal: {
    activityTime: "08:00",
    course: serbianCourse,
    createdDay: -4,
    details: {
      answered: ["reason", "targetDate", "level", "buddy", "placement"],
      level: "A1",
      reason: en("My partner's family lives in Belgrade"),
      targetScore: "A2",
    },
    key: "belgrade",
    kind: "language",
    plan: {
      items: [
        { day: -4, kind: "lesson", lesson: "introduce-yourself", round: 0, status: "done" },
        { day: -3, kind: "lesson", lesson: "ask-a-name", round: 0, status: "done" },
        { day: -2, kind: "lesson", lesson: "hello-and-thanks", round: 0, status: "done" },
        { day: -1, kind: "lesson", lesson: "didnt-understand", round: 0, status: "done" },
        { day: 0, kind: "lesson", lesson: "meeting-someone-new", round: 0, status: "todo" },
        { chapter: "getting-around", kind: "chapter", round: 1, status: "todo" },
      ],
    },
    prompt: en("i want to learn serbian to talk with my partner's family in belgrade"),
    title: en("Serbian for family visits"),
  },
  history: { accuracy: 0.8, days: 4, energy: 70, minutesPerDay: 12, skipChance: 0 },
  key: "nina",
  language: "en",
  languageHistory: ninaLanguageHistory,
  memory: [
    { category: "goals", statement: en("Wants to talk with their partner's family in Belgrade") },
  ],
  milestones: [],
  name: "Nina Walsh",
  session: null,
  skills: [],
  timeZone: "America/New_York",
  username: "nina_belgrade",
};
