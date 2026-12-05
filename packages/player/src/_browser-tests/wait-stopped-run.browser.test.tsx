import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import {
  type FollowedRunProps,
  GenerationFollowerProvider,
} from "@zoonk/learn/generation/generation-follower";
import { type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { NextStop, type NextStopActions } from "@zoonk/learn/session/next-stop";
import { type DayStep, type LessonReadiness } from "@zoonk/learn/session/session-types";
import { createContext, use } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import {
  PlacementWaiting,
  useWaitLeave,
} from "../../../learn/src/onboarding/steps/placement-waiting";
import { render } from "../_test-utils/render";

const ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: { buddy: "/buddy", journey: "/plan", signUp: "/login", today: "/", upgrade: "/plus" },
};

const QUESTION = "Which gas do plants take in?";

/** Each test its own deck: the device remembers a deck once read, and where its quiz got to. */
const newDeck = (): WarmUpDeck => ({
  cards: [QUESTION, "Which part of a plant makes food?"].map((question, index) => ({
    id: `card-${index}`,
    options: [
      { correct: true, id: "a", text: "Carbon dioxide" },
      { correct: false, id: "b", text: "Helium" },
    ],
    question,
    reveal: "Plants take in carbon dioxide.",
  })),
  id: crypto.randomUUID(),
  language: "en",
});

const BLOCK = {
  estimatedMinutes: 6,
  kind: "learn",
  lessonId: crypto.randomUUID(),
  position: 2,
  title: "Photosynthesis",
} as DayStep;

const RUNNING: GenerationRun = {
  failure: null,
  status: "following",
  steps: { planLesson: "started" },
};

const STOPPED: GenerationRun = {
  ...RUNNING,
  failure: "generation",
  retry: vi.fn(),
  status: "failed",
};

const PAUSED: GenerationRun = { ...STOPPED, failure: "connection" };

const RunContext = createContext<GenerationRun>(RUNNING);

function FakeFollower({ children }: FollowedRunProps) {
  return children(use(RunContext));
}

const WRITING: LessonReadiness = { generationId: "run-1", setAside: false, status: "generating" };
const FAILED: LessonReadiness = { generationId: null, setAside: false, status: "failed" };

const readiness = { current: WRITING };

function UpNext({
  deck,
  generationId = "run-1",
  lesson = "writing",
  run,
}: {
  deck: WarmUpDeck;
  generationId?: string;
  lesson?: "failed" | "writing";
  run: GenerationRun;
}) {
  const actions: NextStopActions = {
    readLesson: async () => readiness.current,
    refresh: vi.fn(),
    start: vi.fn(async () => true),
    stop: vi.fn(async () => true),
  };

  return (
    <LearnProvider adapters={ADAPTERS}>
      <GenerationFollowerProvider follower={FakeFollower}>
        <RunContext value={run}>
          <NextStop
            actions={actions}
            alternative={null}
            block={BLOCK}
            blocks={[BLOCK]}
            exitHref="/"
            generationId={generationId}
            goalId="goal"
            lesson={lesson}
            minutesLeft={20}
            notWritten={null}
            sessionBar={{ completed: 1, total: 3 }}
            warmUp={deck}
          />
        </RunContext>
      </GenerationFollowerProvider>
    </LearnProvider>
  );
}

/** Onboarding's placement wait, with the way on its screens give it. */
function OnboardingPlacementWait({ deck, run }: { deck: WarmUpDeck; run: GenerationRun }) {
  const skip = useWaitLeave(true);

  return (
    <PlacementWaiting
      buildFailed={false}
      onQuestions={vi.fn()}
      onSkip={vi.fn()}
      poll={{ restart: vi.fn(), status: "polling" }}
      questionsReady={false}
      readWarmUp={async () => deck}
      run={{ ...run, warmUpId: deck.id }}
      skip={skip}
      skipping={false}
    />
  );
}

function Placement({ deck, run }: { deck: WarmUpDeck; run: GenerationRun }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <OnboardingPlacementWait deck={deck} run={run} />
    </LearnProvider>
  );
}

const LONG_QUIET_MS = 20 * 60_000;

const question = () => page.getByText(QUESTION);
const helium = () => page.getByRole("radio", { name: /Helium/u });

const picked = () => page.getByRole("radio", { checked: true });

/** The learner was mid-question, or had already answered it, when the run stopped. */
async function reach(state: "answered" | "midQuestion") {
  if (state === "answered") {
    await helium().click();
  }

  await expect.element(helium()).toHaveAttribute("aria-checked", String(state === "answered"));
}

describe("a wait whose run stops takes the quiz away whole", () => {
  beforeEach(() => {
    readiness.current = WRITING;
  });

  it.each(["midQuestion", "answered"] as const)(
    "Up next, once readiness says the stopped run's lesson failed, before the session's snapshot does: %s",
    async (state) => {
      const deck = newDeck();
      const view = render(<UpNext deck={deck} run={RUNNING} />);

      await expect.element(question()).toBeVisible();

      await reach(state);

      view.rerender(<UpNext deck={deck} run={PAUSED} />);

      await expect.element(question()).toBeVisible();

      readiness.current = FAILED;
      view.rerender(<UpNext deck={deck} run={STOPPED} />);

      await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();
      await expect.element(question()).not.toBeInTheDocument();
      await expect.element(helium()).not.toBeInTheDocument();

      await page.getByRole("button", { name: "Try again" }).click();
      readiness.current = { ...WRITING, generationId: "run-2" };
      view.rerender(<UpNext deck={deck} generationId="run-2" run={RUNNING} />);

      // A fresh quiz: a card with nothing picked, wherever the deck had got to.
      await expect.element(page.getByRole("radiogroup")).toBeVisible();
      await expect.element(picked()).not.toBeInTheDocument();
    },
  );

  it("Up next keeps the wait when readiness says another run is writing the lesson", async () => {
    const deck = newDeck();
    const view = render(<UpNext deck={deck} run={RUNNING} />);

    await expect.element(question()).toBeVisible();

    readiness.current = { ...WRITING, generationId: "run-2" };
    view.rerender(<UpNext deck={deck} run={STOPPED} />);

    await expect.element(page.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    await expect.element(question()).toBeVisible();
  });

  it("Up next never calls a slow run stuck on its own, however long it's quiet", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    render(<UpNext deck={newDeck()} run={RUNNING} />);

    await expect.element(question()).toBeVisible();

    await vi.advanceTimersByTimeAsync(LONG_QUIET_MS);

    await expect.element(question()).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it.each(["midQuestion", "answered"] as const)(
    "the placement wait, once its run stops, and not when only the connection drops: %s",
    async (state) => {
      const deck = newDeck();
      const view = render(<Placement deck={deck} run={RUNNING} />);

      await expect.element(question()).toBeVisible();

      await reach(state);

      view.rerender(<Placement deck={deck} run={PAUSED} />);

      await expect.element(question()).toBeVisible();

      view.rerender(<Placement deck={deck} run={STOPPED} />);

      await expect.element(page.getByText("Something went wrong on our side")).toBeVisible();
      await expect.element(question()).not.toBeInTheDocument();
      await expect.element(helium()).not.toBeInTheDocument();
    },
  );
});
