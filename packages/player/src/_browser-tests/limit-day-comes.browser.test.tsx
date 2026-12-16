import { LessonNotWrittenNotice } from "@zoonk/learn/_components/lesson-not-written-notice";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { DroppedCallScreen } from "../../../learn/src/language/conversation/dropped-call-screen";
import { render } from "../_test-utils/render";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: {
    buddy: "/buddy",
    journey: "/plan",
    signUp: "/login",
    speaking: "/speaking",
    today: "/",
    upgrade: "/plus",
  },
};

const passed = () => new Date(Date.now() - 60 * 1000).toISOString();

describe("a limit whose day has come", () => {
  it("offers Start for a refusal reopened after its day, as from the lesson's address", async () => {
    render(
      <LearnProvider adapters={ADAPTERS}>
        <LessonNotWrittenNotice
          linkComponent={ADAPTERS.linkComponent}
          onRetry={vi.fn()}
          reason={{
            limit: {
              availableAt: new Date(Date.now() - 60 * 1000).toISOString(),
              period: "rolling30Days",
              status: "limitReached",
              tier: "free",
            },
            status: "refused",
          }}
          routes={{ signUp: "/login", upgrade: "/plus" }}
        />
      </LearnProvider>,
    );

    await expect.element(page.getByRole("button", { exact: true, name: "Start" })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Subscribe" })).not.toBeInTheDocument();
  });

  it("says the dropped call can be made again, with no Subscribe, once its call time comes back", async () => {
    render(
      <LearnProvider adapters={ADAPTERS}>
        <DroppedCallScreen
          kind="practice"
          dropped={{ reason: "limit", retry: null }}
          limit={{
            availableAt: new Date(Date.now() + 1500).toISOString(),
            period: "rolling30Days",
            tier: "free",
          }}
          microphoneProblem={null}
          name="Linda"
          onEnd={vi.fn()}
          onRetry={vi.fn()}
          onStart={vi.fn()}
          onTakeover={vi.fn()}
          title="Practice call"
        />
      </LearnProvider>,
    );

    await expect.element(page.getByText("You’ve used your call time")).toBeVisible();

    const line = page.getByText(/subscribe to keep going\.$/u).element();

    await expect.element(page.getByRole("button", { name: "Call again" })).toBeVisible();
    await expect.element(page.getByText("You can try again now.")).toBeVisible();
    // The same notice says it: a new one in its place would be read out as a new refusal.
    expect(page.getByText("You can try again now.").element()).toBe(line);
    await expect.element(page.getByRole("link", { name: "Subscribe" })).not.toBeInTheDocument();
    await expect.element(page.getByText("You’ve used your call time")).not.toBeInTheDocument();
    await expect.element(page.getByText("Your call time is back")).toBeVisible();
  });

  it("keeps the lesson's gate when its start is refused with a day this device already shows as past", async () => {
    const lesson = buildLesson([teachingStep("check")]);

    const startLesson = vi
      .fn<LessonPlayerAdapters["startLesson"]>()
      .mockResolvedValue({
        availableAt: passed(),
        period: "rolling30Days",
        reason: "limitReached",
        tier: "free",
        total: 20,
      });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { startLesson }),
      lesson,
      takeNavigationStart: () => true,
    });

    await expect
      .element(page.getByRole("heading", { name: "You’ve used your free lessons" }))
      .toBeVisible();

    await expect.element(page.getByRole("link", { name: "Subscribe" })).toBeVisible();
    expect(page.getByRole("button", { exact: true, name: "Start" }).query()).toBeNull();
  });
});
