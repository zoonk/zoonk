import { en } from "../../_utils/localize";
import { serbianCourse } from "../../library/serbian/serbian-course";
import { type SeedLearner } from "../types";

/** An English speaker starting Serbian, which lessons write in Cyrillic, one lesson in. */
export const ninaSerbian: SeedLearner = {
  attempts: [],
  brainPower: 40,
  email: "v2-serbian@zoonk.test",
  goal: {
    course: serbianCourse,
    createdDay: -2,
    dailyMinutes: 15,
    details: {
      answered: ["reason", "targetDate", "level", "buddy", "placement", "schedule"],
      level: "A1",
      reason: en("My partner's family lives in Belgrade"),
      targetScore: "A2",
    },
    key: "belgrade",
    kind: "language",
    plan: {
      items: [
        { day: -1, kind: "lesson", lesson: "hello-and-thanks", phase: 0, status: "done" },
        { day: 0, kind: "lesson", lesson: "introduce-yourself", phase: 0, status: "todo" },
        { chapter: "getting-around", kind: "chapter", phase: 1, status: "todo" },
      ],
      phases: [{ name: en("Saying your first words") }, { name: en("Finding your way") }],
    },
    prompt: en("i want to learn serbian to talk with my partner's family in belgrade"),
    studyTime: "08:00",
    title: en("Serbian for family visits"),
  },
  history: { accuracy: 0.8, days: 1, energy: 70, minutesPerDay: 12, skipChance: 0 },
  key: "nina",
  language: "en",
  memory: [
    {
      category: "goals",
      origin: "said",
      statement: en("Wants to talk with their partner's family in Belgrade"),
    },
  ],
  milestones: [],
  name: "Nina Walsh",
  session: { finished: 0 },
  skills: [],
  timeZone: "America/New_York",
  username: "nina_belgrade",
};
