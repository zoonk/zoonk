import { PHONE_AND_LAPTOP, PINNED_ACTION, type Scenario, type Step } from "./shape.mts";

export const FIRST_SET = {
  lessons: ["An almost empty atom", "The nucleus", "The electron cloud"],
  title: "Inside the atom",
};

/** Learn's one button, under the lesson it starts. */
const COVER = "[data-slot=cover]";
const COVER_ACTIONS = "[data-slot=cover-actions]";

const FIRST_SET_PERSONA = {
  fixture: "first-set",
  persona: { flags: ["--day", "1"], name: "maya" },
};

const FINISH_LESSON: Step[] = [
  { click: "Start" },
  { wait: "A cloud, not a little ball" },
  { click: "Continue" },
  { wait: "Stage 1" },
];

export const STUDY_SET_SCENARIOS: Scenario[] = [
  {
    anchors: [PINNED_ACTION],
    evidence: [
      '[data-slot=bottom-bar] :text-is("Not now")',
      'h1:text-is("Same time tomorrow?")',
      'text="Daily email reminder"',
    ],
    from: "/learn",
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
    from: "/learn",
    id: "session.block-done",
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
    anchors: [],
    evidence: [`${COVER} :text-is("Review")`, "[data-slot=road]", "[data-slot=stage-lessons]"],
    id: "learn.review",
    prerequisites: { persona: { flags: ["--locale", "en"], name: "ana" } },
    proof: "Start",
    proofWithin: COVER_ACTIONS,
    reach: [],
    screen: "/learn",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [],
    evidence: [`${COVER_ACTIONS} :text-is("Skip")`, "[data-slot=cover-picture][data-kind=mock]"],
    id: "learn.mock",
    prerequisites: { persona: { flags: ["--locale", "en"], name: "ana" }, state: "mock-ready" },
    proof: "Start",
    proofWithin: COVER_ACTIONS,
    reach: [],
    screen: "/learn",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [],
    evidence: [`${COVER} :text-is("The next level starts where you finished.")`],
    id: "learn.finished",
    prerequisites: { fixture: "finished-goal", persona: { flags: ["--day", "1"], name: "maya" } },
    proof: "Keep going",
    proofWithin: COVER_ACTIONS,
    reach: [],
    screen: "/learn",
    sizes: PHONE_AND_LAPTOP,
  },
];
