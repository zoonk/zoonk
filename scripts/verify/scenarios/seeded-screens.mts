import { PHONE_AND_LAPTOP, type Scenario } from "./shape.mts";

function seeded({
  id,
  fixture,
  screen,
  proof,
  proofWithin,
  reach = [],
  evidence = [],
  free = false,
  locale,
}: {
  id: string;
  fixture: string;
  screen: string;
  proof: string;
  proofWithin?: string;
  reach?: Scenario["reach"];
  evidence?: string[];
  free?: boolean;
  locale?: string;
}): Scenario {
  return {
    anchors: [],
    evidence,
    id,
    prerequisites: {
      fixture,
      persona: {
        flags: [...(free ? ["--free"] : []), ...(locale ? ["--locale", locale] : [])],
        name: "maya",
      },
    },
    proof,
    proofWithin,
    reach,
    screen,
    sizes: PHONE_AND_LAPTOP.map((size) => ({ ...size, locale })),
  };
}

export const SEEDED_SCREEN_SCENARIOS: Scenario[] = [
  seeded({
    fixture: "understood",
    id: "onboarding.understood.edit",
    proof: "Save",
    proofWithin: "li form:has(input[data-slot=input])",
    reach: [{ click: "Edit Goal" }],
    screen: "/start",
  }),
  seeded({
    evidence: ['[role=alert] a:has-text("See plan")'],
    fixture: "goal-limit",
    free: true,
    id: "plan-link.goal-limit",
    proof: "Subscribe",
    proofWithin: "[role=alert]",
    reach: [{ click: "Start my own plan" }],
    screen: "/plan-link/[plan]",
  }),
  {
    ...seeded({
      evidence: ['button[aria-pressed=true]:has-text("Not sure")'],
      fixture: "mock",
      id: "mock.flagged.save-failed",
      proof: "Try again before you move on",
      proofWithin: "[role=status]",
      reach: [{ click: "Not sure" }, { press: "Escape" }],
      screen: "/mock/[mock]",
    }),
    failure: "mock-save",
    prerequisites: {
      fixture: "mock",
      persona: { flags: ["--locale", "en"], name: "ana" },
      state: "mock-in-progress",
    },
  },
  seeded({
    fixture: "unit",
    id: "unit.finished",
    locale: "pt",
    proof: "I can already…",
    screen: "/content/units/[unit]",
  }),
  seeded({
    fixture: "paused",
    id: "today.paused",
    proof: "This goal is paused.",
    screen: "/today",
  }),
  {
    ...seeded({
      fixture: "failed-plan",
      id: "plan.build-failed",
      proof: "Try again",
      proofWithin:
        '[role=alert]:has-text("Something went wrong on our side"), [role=alert]:has-text("Building your plan stopped"), [role=alert]:has-text("Your plan didn\'t start")',
      screen: "/start/[goal]",
    }),
    failure: "plan-build",
  },
  {
    anchors: [],
    id: "login.expired",
    prerequisites: { persona: "visitor" },
    proof: "Logging in took too long. Try again.",
    reach: [],
    screen: "/login?error=auth",
    sizes: PHONE_AND_LAPTOP,
  },
  seeded({
    evidence: ['[data-slot=today-row-lines] :text-is("Practice 1")'],
    fixture: "numbered-practice",
    id: "today.two-practice",
    proof: "Practice 2",
    proofWithin: "[data-slot=today-session-list]",
    screen: "/today",
  }),
  seeded({
    fixture: "suggested",
    id: "today.no-goal.suggested",
    proof: "Build a plan in 1 minute.",
    proofWithin: '[aria-label="Suggested goal"]',
    screen: "/today",
  }),
  seeded({
    evidence: ["text=/Rematch tomorrow/"],
    fixture: "lost",
    id: "challenge.lost",
    proof: "See result",
    screen: "/challenge/[challenge]",
  }),
  seeded({
    fixture: "uploads",
    free: true,
    id: "materials.upload-limit",
    proof: "You've used your uploads",
    reach: [
      { click: "Study your own material" },
      { click: "Paste text" },
      { fill: { field: "Your text", value: "Scenario notes about ratios and proportions." } },
      { click: "Add text" },
      { wait: "You've used your uploads" },
    ],
    screen: "/start",
  }),
  {
    ...seeded({
      evidence: ['[data-slot="task-aside"]'],
      fixture: "challenge",
      id: "challenge.aside",
      proof: "Beat the Trickster",
      screen: "/challenge/[challenge]",
    }),
    sizes: [{ pointer: "keys", size: "laptop" }],
  },
  {
    ...seeded({
      evidence: ['[data-slot="task-aside"]'],
      fixture: "call",
      id: "call.aside",
      locale: "pt",
      proof: "Practice call",
      screen: "/conversation/[conversation]",
    }),
    sizes: [{ locale: "pt", pointer: "keys", size: "laptop" }],
  },
  seeded({
    evidence: [
      '[data-slot="mistakes-inbox"] > button[aria-controls]',
      '[data-slot="mistakes-inbox"] > section:not([hidden])',
    ],
    fixture: "mistakes",
    id: "mistakes.topics",
    proof: "Mistakes notebook",
    proofWithin: "main",
    screen: "/mistakes",
  }),
  {
    anchors: [],
    evidence: [
      'button:has-text("Continue with Google") svg',
      'button:has-text("Continue with Apple") svg',
    ],
    id: "login.brand-marks",
    prerequisites: { persona: "visitor" },
    proof: "Log in or create an account",
    reach: [],
    screen: "/login",
    sizes: PHONE_AND_LAPTOP,
  },
];
