import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import {
  type FollowedRunProps,
  GenerationFollowerProvider,
} from "@zoonk/learn/generation/generation-follower";
import { type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { SampleLessonsProvider } from "@zoonk/learn/sample-lessons/sample-lessons-context";
import { type LessonReadiness } from "@zoonk/learn/session/session-types";
import { UpNext } from "@zoonk/learn/session/up-next";
import { createContext, use } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import {
  PlacementWaiting,
  useWaitLeave,
} from "../../../learn/src/onboarding/steps/placement-waiting";
import { LESSON_NEXT, LESSON_STOP } from "../_test-utils/next-set";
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

const SAMPLE: SampleLesson = {
  course: { id: crypto.randomUUID(), languageFlag: null, targetLanguage: null, title: "Python" },
  kind: "learn",
  lesson: { id: crypto.randomUUID(), minutes: 3, title: "What a program is" },
};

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

function WaitingUpNext({
  generationId = "run-1",
  lesson = "writing",
  run,
}: {
  generationId?: string;
  lesson?: "failed" | "writing";
  run: GenerationRun;
}) {
  const actions = {
    readLesson: async () => readiness.current,
    refresh: vi.fn(),
    start: vi.fn(async () => true),
  };

  return (
    <LearnProvider adapters={ADAPTERS}>
      <GenerationFollowerProvider follower={FakeFollower}>
        <RunContext value={run}>
          <UpNext
            actions={actions}
            exitHref="/"
            generationId={generationId}
            goalId="goal"
            lesson={lesson}
            next={LESSON_NEXT}
            shown={{ setId: LESSON_NEXT.set.id, stop: LESSON_STOP }}
          />
        </RunContext>
      </GenerationFollowerProvider>
    </LearnProvider>
  );
}

/** Onboarding's placement wait, with the way on its screens give it. */
function OnboardingPlacementWait({ run }: { run: GenerationRun }) {
  const skip = useWaitLeave(true);

  return (
    <PlacementWaiting
      buildFailed={false}
      onQuestions={vi.fn()}
      onSkip={vi.fn()}
      poll={{ restart: vi.fn(), status: "polling" }}
      questionsReady={false}
      run={run}
      skip={skip}
      skipping={false}
    />
  );
}

function Placement({ run }: { run: GenerationRun }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <SampleLessonsProvider hrefOf={(id) => `/learn/${id}`} lessons={[SAMPLE]}>
        <OnboardingPlacementWait run={run} />
      </SampleLessonsProvider>
    </LearnProvider>
  );
}

const LONG_QUIET_MS = 20 * 60_000;

const tryAgain = () => page.getByRole("button", { name: "Try again" });
const steps = () => page.getByRole("list", { name: "Writing your lesson" });

describe("a wait whose run stops offers to try again, and one that only lost its updates doesn't", () => {
  beforeEach(() => {
    readiness.current = WRITING;
  });

  it("up next, once readiness says the stopped run's lesson failed, before the session's snapshot does", async () => {
    const view = render(<WaitingUpNext run={RUNNING} />);

    await expect.element(steps()).toBeVisible();

    view.rerender(<WaitingUpNext run={PAUSED} />);

    await expect.element(page.getByRole("button", { name: "Reconnect" })).toBeVisible();

    readiness.current = FAILED;
    view.rerender(<WaitingUpNext run={STOPPED} />);

    await expect.element(tryAgain()).toBeVisible();
    await expect.element(steps()).not.toBeInTheDocument();

    await tryAgain().click();
    readiness.current = { ...WRITING, generationId: "run-2" };
    view.rerender(<WaitingUpNext generationId="run-2" run={RUNNING} />);

    await expect.element(steps()).toBeVisible();
  });

  it("up next keeps the wait when readiness says another run is writing the lesson", async () => {
    const view = render(<WaitingUpNext run={RUNNING} />);

    await expect.element(steps()).toBeVisible();

    readiness.current = { ...WRITING, generationId: "run-2" };
    view.rerender(<WaitingUpNext run={STOPPED} />);

    await expect.element(tryAgain()).not.toBeInTheDocument();
    await expect.element(steps()).toBeVisible();
  });

  it("up next never calls a slow run stuck on its own, however long it's quiet", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    render(<WaitingUpNext run={RUNNING} />);

    await expect.element(steps()).toBeVisible();

    await vi.advanceTimersByTimeAsync(LONG_QUIET_MS);

    await expect.element(steps()).toBeVisible();
    await expect.element(tryAgain()).not.toBeInTheDocument();
  });

  it("the placement wait keeps the lessons to try whatever happens to its run", async () => {
    const lesson = page.getByRole("link", { name: /Python/u });
    const view = render(<Placement run={RUNNING} />);

    await expect.element(page.getByText("Getting your test ready")).toBeVisible();

    view.rerender(<Placement run={PAUSED} />);

    await expect.element(page.getByRole("button", { name: "Reconnect" })).toBeVisible();

    view.rerender(<Placement run={STOPPED} />);

    await expect.element(tryAgain()).toBeVisible();
    await expect.element(lesson).toBeVisible();
  });
});
