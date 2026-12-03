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
    evidence: ["form:has(input[data-slot=input])"],
    fixture: "understood",
    id: "onboarding.understood.edit",
    proof: "Save",
    proofWithin: "[data-slot=bottom-bar]",
    reach: [{ click: "Edit Goal" }],
    screen: "/start",
  }),
  seeded({
    evidence: ['[data-slot=shared-plan-slots] button:has-text("Make room")'],
    fixture: "goal-limit",
    free: true,
    id: "plan-link.goal-limit",
    proof: "Subscribe",
    proofWithin: "[data-slot=shared-plan-slots]",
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
  seeded({ fixture: "paused", id: "today.paused", proof: "Paused", screen: "/today" }),
  {
    ...seeded({
      evidence: ['[data-slot=bottom-bar] button:has-text("Try again")'],
      fixture: "failed-plan",
      id: "plan.build-failed",
      proof: "Building your plan stopped",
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
    evidence: ['[data-slot=today-list] :text-is("Practice 1")'],
    fixture: "numbered-practice",
    id: "today.two-practice",
    proof: "Practice 2",
    proofWithin: "[data-slot=today-list]",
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
    evidence: ['a:has-text("Subscribe")'],
    fixture: "uploads",
    free: true,
    id: "materials.upload-limit",
    proof: "Uploads",
    proofWithin: "[data-slot=limit-row]",
    reach: [{ click: "Study your own material" }],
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
