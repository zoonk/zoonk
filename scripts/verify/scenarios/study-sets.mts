import { PHONE_AND_LAPTOP, PINNED_ACTION, type Scenario, type Step } from "./shape.mts";

export const FIRST_SET = {
  lessons: ["An almost empty atom", "The nucleus", "The electron cloud"],
  title: "Inside the atom",
};

const CURRENT_STOP = "[data-slot=today-set] [data-slot=stop-row][aria-current=step]";

const FIRST_SET_PERSONA = {
  fixture: "first-set",
  persona: { flags: ["--day", "1"], name: "maya" },
};

const FINISH_LESSON: Step[] = [
  { click: "Start" },
  { wait: "A cloud, not a little ball" },
  { click: "Continue" },
  { wait: "Lesson complete" },
];

export const STUDY_SET_SCENARIOS: Scenario[] = [
  {
    anchors: [PINNED_ACTION],
    evidence: [
      '[data-slot=bottom-bar] :text-is("Not now")',
      'h1:text-is("Same time tomorrow?")',
      'text="Daily email reminder"',
    ],
    from: "/today",
    id: "lesson.reminder",
    prerequisites: FIRST_SET_PERSONA,
    proof: "Remind me",
    proofWithin: "[data-slot=bottom-bar]",
    reach: [...FINISH_LESSON, { click: "Continue" }],
    screen: "/learn/[lesson]",
    sizes: PHONE_AND_LAPTOP,
    writes: true,
  },
  {
    anchors: [PINNED_ACTION],
    evidence: ['[data-slot=stops-line][aria-label="3 of 3 done"]'],
    from: "/today",
    id: "session.set-done",
    prerequisites: FIRST_SET_PERSONA,
    proof: "Continue",
    proofWithin: "[data-slot=bottom-bar]",
    reach: [
      ...FIRST_SET.lessons.slice(1).flatMap((lesson) => [...FINISH_LESSON, { storyTo: lesson }]),
      ...FINISH_LESSON,
      { storyTo: FIRST_SET.title },
    ],
    screen: "/learn/[lesson]",
    sizes: PHONE_AND_LAPTOP,
    writes: true,
  },
  {
    anchors: [PINNED_ACTION],
    evidence: [
      '[data-slot=bottom-bar] :text-is("Start")',
      "[data-slot=today-set] [data-slot=day-meter]",
    ],
    id: "today.review",
    prerequisites: { persona: { flags: ["--locale", "en"], name: "pedro" } },
    proof: "Review",
    proofWithin: CURRENT_STOP,
    reach: [],
    screen: "/today",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [PINNED_ACTION],
    evidence: [
      '[data-slot=bottom-bar] :text-is("Skip")',
      `${CURRENT_STOP} :text-is("The real paper")`,
      "[data-slot=today-set]:not(:has([data-slot=day-meter])) [data-slot=following-set]",
    ],
    id: "today.mock",
    prerequisites: { persona: { flags: ["--locale", "en"], name: "ana" }, state: "mock-ready" },
    proof: "Start",
    proofWithin: "[data-slot=bottom-bar]",
    reach: [],
    screen: "/today",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [PINNED_ACTION],
    evidence: [
      '[data-slot=today-finished] :text-is("Next level")',
      '[data-slot=today-finished] :text-is("Starts where you finished.")',
    ],
    id: "today.finished",
    prerequisites: { fixture: "finished-goal", persona: { flags: ["--day", "1"], name: "maya" } },
    proof: "Keep going",
    proofWithin: "[data-slot=bottom-bar]",
    reach: [],
    screen: "/today",
    sizes: PHONE_AND_LAPTOP,
  },
];
