import { LearnProvider } from "@zoonk/learn/learn-provider";
import { LevelCheckOfferCard } from "@zoonk/learn/session/level-check-offer";
import { type StoryMoment } from "@zoonk/learn/session/session-types";
import { SessionStory } from "@zoonk/learn/session/story/session-story";
import { type StoryBeat } from "@zoonk/learn/session/story/story-beats";
import { StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "../_test-utils/render";
import { PreviewLink } from "../preview/preview-link";

const DONE: StoryBeat = {
  brainPower: 12,
  correct: 8,
  id: "done",
  kind: "done",
  netScore: null,
  stage: null,
  taskKind: "learn",
  total: 10,
};

const ENDED: StoryMoment = {
  goalId: "goal",
  goalNext: { datedMock: null, mistakes: null, stage: null, status: "preparing", writing: false },
};

const ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: PreviewLink,
  loadCountries: () => Promise.resolve([]),
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    today: "/today",
    upgrade: "/subscription",
  },
};

describe("a lesson's story", () => {
  it("lets the learner return to glasses left for now and wear them once", async () => {
    const wearGlasses = vi.fn(async () => true);

    const glasses: StoryBeat = {
      id: "glasses",
      key: "star",
      kind: "milestone",
      milestoneId: "d5c9807a-7992-4210-813e-ff35fc909c94",
      milestoneKind: "glasses",
      shownAt: null,
    };

    render(
      <LearnProvider adapters={ADAPTERS}>
        <StoryHostProvider
          host={{
            certificatePath: () => "/certificate",
            markCertificateShown: vi.fn(),
            markMilestoneShown: vi.fn(),
            soundsEnabled: false,
            wearGlasses,
          }}
        >
          <SessionStory
            beats={[DONE, glasses, { id: "energy", kind: "energy", reached: 100 }]}
            buddy={null}
            exitHref="/today"
            moment={ENDED}
          />
        </StoryHostProvider>
      </LearnProvider>,
    );

    const back = page.getByRole("button", { name: "Previous screen" });
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Star glasses!" })).toBeVisible();
    await expect.element(back).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Not now" }).click();
    await back.click();

    expect(wearGlasses).not.toHaveBeenCalled();

    await page.getByRole("button", { name: /^Wear them/u }).click();
    await back.click();

    await expect.element(page.getByText("Wearing them")).toBeVisible();
    expect(wearGlasses).toHaveBeenCalledExactlyOnceWith("star");
  });

  it("offers the earned level check even when nothing is ready next", async () => {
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
});
