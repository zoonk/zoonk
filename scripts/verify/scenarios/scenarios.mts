import { PLACEMENT_SCENARIOS } from "./placement.mts";
import { SEEDED_SCREEN_SCENARIOS } from "./seeded-screens.mts";
import { type Anchor, PHONE_AND_LAPTOP, PINNED_ACTION, type Scenario } from "./shape.mts";
import { STATE_SCENARIOS } from "./states.mts";
import { STUDY_SET_SCENARIOS } from "./study-sets.mts";

export type { Prerequisites, Scenario } from "./shape.mts";

/**
 * The named states a screen can be in, shared by the web, Android and Apple.
 * A capture says which scenario it shows; the evaluator fails a scenario a run was asked for and
 * didn't capture, one it doesn't know, and an anchor that moved between the two scenarios of a
 * pair. Whoever adds a branch to a screen (a gate, a limit, a notice, a wait) adds its scenario
 * to the registry.
 */
/** A laptop at twice the default text: large-text learners on the web, otherwise unmeasured. */
const LAPTOP_TEXT_2X: Scenario["sizes"][number] = { pointer: "keys", size: "laptop", textScale: 2 };

const SHEET_FRAME: Anchor = {
  id: "sheet-frame",
  web: "[data-slot=drawer-popup], [data-slot=side-panel-content]",
};

export const SCENARIOS: Scenario[] = [
  // The states the owner's catches needed.
  {
    anchors: [],
    id: "plan.path",
    prerequisites: { persona: { name: "maya" } },
    proof: "Your path",
    reach: [],
    screen: "/plan",
    sizes: [
      ...PHONE_AND_LAPTOP,
      { pointer: "touch", size: "tablet" },
      { locale: "de", pointer: "touch", size: "phone" },
      { locale: "ja", pointer: "touch", size: "phone" },
      { pointer: "touch", size: "phone", textScale: 2 },
      { locale: "fr", pointer: "touch", size: "phone", textScale: 2 },
      { locale: "ja", pointer: "touch", size: "phone", textScale: 2 },
      LAPTOP_TEXT_2X,
    ],
  },
  {
    anchors: [],
    id: "plan.path.exam",
    prerequisites: { persona: { name: "ana" } },
    proof: "Subjects",
    reach: [],
    screen: "/plan",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [SHEET_FRAME],
    id: "plan.path.sheet",
    prerequisites: { persona: { name: "maya" }, state: "reveal" },
    proof: "Your path",
    proofWithin: SHEET_FRAME.web,
    reach: [{ click: "Your path" }],
    screen: "/today",
    sizes: [{ pointer: "touch", size: "phone" }],
  },
  {
    anchors: [],
    id: "settings.conditions.past-nine",
    prerequisites: { persona: { name: "maya" } },
    proof: "Something else",
    reach: [],
    screen: "/settings/about-you/conditions",
    sizes: [...PHONE_AND_LAPTOP, { pointer: "touch", size: "tablet" }],
  },
  {
    anchors: [],
    id: "settings.conditions.end",
    prerequisites: { persona: { name: "maya" } },
    proof: "Something else",
    reach: [{ scroll: "end" }],
    screen: "/settings/about-you/conditions",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [],
    id: "catalog.visitor",
    prerequisites: { persona: "visitor" },
    proof: "Example courses",
    reach: [],
    screen: "/courses",
    sizes: [{ pointer: "keys", size: "laptop" }],
  },
  // The catalog at a phone's text x2: its subject glyphs and chips, for a large-text learner.
  {
    anchors: [],
    id: "catalog.visitor.large-text",
    prerequisites: { persona: "visitor" },
    proof: "Example courses",
    reach: [],
    screen: "/courses",
    sizes: [{ pointer: "touch", size: "phone", textScale: 2 }],
  },
  {
    anchors: [],
    evidence: ["html:not([data-sidebar-collapsed]) [data-slot=sidebar]"],
    id: "start.visitor.sidebar",
    prerequisites: { persona: "visitor" },
    proof: "What’s your goal?",
    proofWithin: "[data-slot=onboarding-title]",
    reach: [],
    screen: "/start",
    sizes: [{ pointer: "keys", size: "laptop" }],
  },
  {
    anchors: [],
    evidence: ["html[data-sidebar-collapsed] [data-slot=sidebar]"],
    id: "start.visitor.sidebar-collapsed",
    prerequisites: { persona: "visitor", storage: { "sidebar-collapsed": "true" } },
    proof: "What’s your goal?",
    proofWithin: "[data-slot=onboarding-title]",
    reach: [],
    screen: "/start",
    sizes: [{ pointer: "keys", size: "laptop" }],
  },
  {
    anchors: [],
    id: "mock.chooser",
    prerequisites: { persona: { name: "ana" } },
    proof: "One subject",
    reach: [],
    screen: "/mock/new",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [SHEET_FRAME],
    id: "plan.adjust",
    prerequisites: { persona: { name: "ana" } },
    proof: "Adjust plan",
    proofWithin: SHEET_FRAME.web,
    reach: [{ click: "Adjust plan" }],
    screen: "/plan",
    sizes: [{ pointer: "touch", size: "phone" }],
  },
  {
    anchors: [SHEET_FRAME],
    evidence: ['[data-slot=drawer-title]:text-is("Exam date")'],
    id: "plan.adjust.exam-date",
    prerequisites: { persona: { name: "ana" } },
    proof: "Save",
    proofWithin: "[data-slot=drawer-popup]:has(input[type=date]) [data-slot=drawer-footer]",
    reach: [{ click: "Adjust plan" }, { click: "Exam date" }],
    screen: "/plan",
    sizes: PHONE_AND_LAPTOP,
  },
  // A notice under a pinned action (case 9), and a failed lesson's two actions (case 12): reached
  // from a state written on the copy, or listed by what it needs so a run can't skip it unnoticed.
  {
    anchors: [PINNED_ACTION],
    id: "lesson.limit-notice",
    prerequisites: {
      persona: { flags: ["--free", "--day", "1"], name: "maya" },
      state: "lessons-used-up",
    },
    proof: "You’ve used your free lessons",
    reach: [],
    screen: "/session",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [PINNED_ACTION],
    evidence: [
      '[data-slot=today-set] [data-slot=day-meter][aria-label^="0 of "]',
      "[data-slot=today-set] [data-slot=stop-row][aria-current=step]",
    ],
    id: "today.start",
    // Lucas's first set is written in the seed; Maya's waits on lessons only AI outlines.
    prerequisites: { persona: { flags: ["--day", "1", "--locale", "en"], name: "lucas" } },
    proof: "Start",
    proofWithin: "[data-slot=bottom-bar]",
    reach: [],
    screen: "/today",
    sizes: [...PHONE_AND_LAPTOP, LAPTOP_TEXT_2X],
  },
  {
    anchors: [PINNED_ACTION],
    evidence: ["[data-slot=stops-line-next][data-state=failed]"],
    id: "session.lesson-wait.failed",
    prerequisites: { fixture: "failed-lesson", persona: { flags: ["--day", "1"], name: "maya" } },
    proof: "Try again",
    proofWithin: "[data-slot=bottom-bar]",
    reach: [],
    screen: "/session",
    sizes: PHONE_AND_LAPTOP,
  },
  {
    anchors: [],
    evidence: ['[data-slot=maps-not-made] a:has-text("Subscribe")'],
    id: "mind-maps.offer.stopped",
    pair: { change: ["notice"], with: "mind-maps.offer.lifted" },
    prerequisites: { persona: { flags: ["--free"], name: "maya" }, state: "maps-used-up" },
    proof: "New maps",
    proofWithin: "[data-slot=maps-not-made] [data-slot=limit-row]",
    reach: [{ click: "Chapter maps" }],
    screen: "/mind-maps",
    sizes: PHONE_AND_LAPTOP,
  },
  ...STATE_SCENARIOS,
  ...SEEDED_SCREEN_SCENARIOS,
  ...STUDY_SET_SCENARIOS,
  ...PLACEMENT_SCENARIOS,
  {
    anchors: [],
    evidence: ["[data-slot=maps-not-made]:not(:has([data-slot=limit-row]))"],
    id: "mind-maps.offer.lifted",
    prerequisites: { persona: { name: "maya" } },
    proof: "Chapters without a map",
    reach: [{ click: "Chapter maps" }],
    screen: "/mind-maps",
    sizes: [...PHONE_AND_LAPTOP, LAPTOP_TEXT_2X],
  },
];
