import { LearnProvider } from "@zoonk/learn/learn-provider";
import { LevelCheckOfferCard } from "@zoonk/learn/session/level-check-offer";
import { type StoryMoment } from "@zoonk/learn/session/session-types";
import { SessionStory, StoryReadback } from "@zoonk/learn/session/story/session-story";
import { type StoryBeat } from "@zoonk/learn/session/story/story-beats";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "../_test-utils/render";
import { TestLink } from "../_test-utils/render-lesson-player";

const DONE: StoryBeat = {
  brainPower: 12,
  correct: 8,
  id: "done",
  kind: "done",
  netScore: null,
  seconds: 360,
  taskKind: "learn",
  total: 10,
};

const ENDED: StoryMoment = {
  alternativePosition: null,
  blocks: [],
  finishedChapterId: null,
  goalId: "goal",
  held: null,
  localDate: "2026-12-01",
  minutes: { dailyGoal: 15, done: 15, left: 0, planned: 15 },
  next: null,
  sessionBar: { completed: 2, total: 2 },
  sessionCompleted: true,
  sessionId: "session",
};

const ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: (props) => <TestLink {...props}>{props.children}</TestLink>,
  loadCountries: () => Promise.resolve([]),
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    today: "/today",
    upgrade: "/subscription",
  },
};

describe("a session lesson's story", () => {
  it("offers the earned level check even when the day has no next stop", async () => {
    const dismiss = vi.fn(() => Promise.resolve(true));
    const next = vi.fn(() => Promise.resolve(true));

    render(
      <LearnProvider adapters={ADAPTERS}>
        <SessionStory
          beats={[DONE]}
          buddy={null}
          exitHref="/today"
          moment={ENDED}
          offer={
            <LevelCheckOfferCard
              href="/level-check"
              offer={{ goalId: "goal", kind: "quick" }}
              onDismiss={dismiss}
            />
          }
          onContinue={next}
        />
      </LearnProvider>,
    );

    await expect.element(page.getByRole("link", { name: "Take the test" })).toBeVisible();

    await page.getByRole("button", { name: "Not now" }).click();

    await expect.element(page.getByRole("link", { name: "Take the test" })).not.toBeInTheDocument();
    expect(dismiss).toHaveBeenCalledOnce();

    await page.getByRole("button", { name: /^Continue/u }).click();

    expect(next).toHaveBeenCalledOnce();
  });

  it("keeps the belt and its first level on one screen when reread from Up next", async () => {
    render(
      <LearnProvider adapters={ADAPTERS}>
        <StoryReadback
          beats={[
            DONE,
            { brainPower: 7500, color: "orange", id: "level", kind: "level", level: 1 },
            {
              id: "belt",
              key: "orange",
              kind: "milestone",
              milestoneId: "orange",
              milestoneKind: "belt",
              shownAt: null,
            },
          ]}
          buddy={null}
          exitHref="/today"
          goalId="goal"
          renderEnd={({ back }) => (
            <button onClick={back ?? undefined} type="button">
              Back to rewards
            </button>
          )}
        />
      </LearnProvider>,
    );

    await page.getByRole("button", { name: "Back to rewards" }).click();

    await expect.element(page.getByRole("heading", { name: "Orange belt!" })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
  });
});
