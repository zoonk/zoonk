import { LearnProvider } from "@zoonk/learn/learn-provider";
import { SessionSummary } from "@zoonk/learn/session/summary/session-summary";
import { WritingScreen } from "@zoonk/learn/writing/writing-screen";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { SIDEBAR_STATE } from "@zoonk/ui/components/sidebar";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { render } from "../_test-utils/render";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { stubTutorApi } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep, teachingStep } from "../preview/preview-steps";

function aside() {
  return page.getByRole("complementary", { name: "Help with this screen" });
}

function showsRecapRow(): boolean {
  return document.querySelector('[data-slot="lesson-recap-row"]')?.checkVisibility() ?? false;
}

function playQuestion() {
  const lesson = buildLesson([
    explanationStep(playableStepContent.explanation),
    contentStep("check", { content: playableStepContent.check }),
  ]);

  stubTutorApi({ lesson });
  renderLessonPlayer({ lesson, tutor: buildTutor() });
}

const SUPPORTING_TEXT = "Cities that charge cars to enter their center see less traffic. ".repeat(
  8,
);

const LEARN_ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({ children, className, href }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: { buddy: "/buddy", journey: "/plan", signUp: "/login", today: "/", upgrade: "/plus" },
};

function renderEssay() {
  return render(
    <LearnProvider adapters={LEARN_ADAPTERS}>
      <WritingScreen
        actions={{
          finish: vi.fn(async () => true),
          saveDraft: vi.fn(async () => ({ status: "failed" as const })),
          start: vi.fn(async () => ({ status: "failed" as const })),
          submit: vi.fn(async () => null),
        }}
        essay={{
          blockId: "essay-block",
          context: SUPPORTING_TEXT,
          draft: null,
          drafts: [],
          gradesLeft: 3,
          pacing: { minutes: 70, source: "estimated" },
          question: "Should cities charge cars to enter the center?",
          sessionId: "session",
          status: "pending",
          writing: {
            charactersPerLine: 55,
            criteria: [{ id: "a1", name: "Argument", points: null }],
            keySource: "practiceKey",
            lines: 30,
            maxCharactersPerLine: 160,
            minimumWords: 30,
            points: null,
            taskKey: "short",
            title: "Charging cars in city centers",
            unit: "answer",
          },
        }}
        hrefs={{ exit: "/today" }}
      />
    </LearnProvider>,
  );
}

const NO_CHANGE = { after: null, before: null };

function renderSessionSummary() {
  render(
    <LearnProvider adapters={LEARN_ADAPTERS}>
      <SessionSummary
        actions={{
          addExtraTime: vi.fn(),
          keepGoing: vi.fn(),
          refresh: vi.fn(),
          visit: async () => true,
        }}
        buddy={null}
        exitHref="/today"
        goalKind="learn"
        summary={{
          accuracy: 1,
          belt: null,
          bestStreak: 4,
          brainPower: 10,
          buddyAte: { fixes: 0, newIdeas: 0, reviews: 0 },
          capsulesSealed: [],
          ceremony: null,
          certificates: [],
          comesBack: [],
          correct: 4,
          energy: null,
          extraTime: {
            available: false,
            lessons: [],
            maps: null,
            minutes: 0,
            reason: "nothingToStudy",
          },
          finished: true,
          fullMeal: false,
          minutes: 2,
          missions: [],
          mistakesSaved: 0,
          netScore: null,
          newCards: [],
          preparation: NO_CHANGE,
          progress: NO_CHANGE,
          questions: 4,
          reminderOffer: null,
          sessionId: "session",
          skillsMoved: [],
          status: "completed",
          tomorrow: null,
          topHyperdrive: 0,
          week: { days: [] },
        }}
      />
    </LearnProvider>,
  );
}

function stepTitle() {
  return document.querySelector('[data-slot="steps-step"] [data-slot="step-title"]');
}

function shownStreaks(): number {
  return [...document.querySelectorAll("span")].filter(
    (span) => span.textContent === "4 right in a row" && span.checkVisibility(),
  ).length;
}

describe("collapsing a task's sidebar", () => {
  afterEach(() => {
    document.documentElement.removeAttribute(SIDEBAR_STATE.end.attribute);
    localStorage.removeItem(SIDEBAR_STATE.end.key);
  });

  it("moves what it holds into the lesson and remembers the choice", async () => {
    playQuestion();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(aside()).toBeVisible();
    await expect.element(aside().getByText("From the lesson")).toBeVisible();
    await expect.poll(showsRecapRow).toBe(false);
    expect(page.getByRole("button", { name: "Ask Pip" }).query()).toBeNull();

    await page.getByRole("button", { name: "Collapse sidebar" }).click();

    await expect.poll(() => aside().query()).toBeNull();
    await expect.poll(showsRecapRow).toBe(true);
    await expect.element(page.getByRole("button", { name: "Ask Pip" })).toBeVisible();
    expect(localStorage.getItem(SIDEBAR_STATE.end.key)).toBe("true");

    await page.getByRole("button", { name: "Ask Pip" }).click();
    await expect.element(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "Expand sidebar" }).click();

    await expect.element(aside()).toBeVisible();
    await expect.poll(showsRecapRow).toBe(false);
    expect(localStorage.getItem(SIDEBAR_STATE.end.key)).toBe("false");
  });

  it("offers the lesson map from the menu at the lesson's end while the sidebar is collapsed", async () => {
    renderLessonPlayer({
      lesson: buildLesson([teachingStep("check")], {
        summary: { ideas: [{ text: "Electrons live in clouds." }], shape: "hub" },
      }),
    });

    await page
      .getByRole("radio", { name: "Where the electron is most likely to be found" })
      .click();

    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await page.getByRole("button", { name: "Screen options" }).click();
    await page.getByRole("menuitem", { name: "Lesson map" }).click();

    const map = page.getByRole("dialog", { name: "Lesson map" });
    await expect.element(map.getByText("Electrons live in clouds.")).toBeVisible();
  });

  it("keeps the choice on every task, each showing what its sidebar held in the column", async () => {
    const essay = renderEssay();
    await page.getByRole("button", { exact: true, name: "Write" }).click();
    const essayAside = page.getByRole("complementary", { name: "Question" });
    await expect.element(essayAside).toBeVisible();

    await page.getByRole("button", { name: "Collapse sidebar" }).click();

    await expect.poll(() => essayAside.query()).toBeNull();
    await expect.element(page.getByRole("heading", { name: "What to write" })).toBeVisible();
    essay.unmount();

    playQuestion();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
    expect(aside().query()).toBeNull();
    await expect.poll(showsRecapRow).toBe(true);
  });

  it("takes the day's rewards away with the sidebar and brings them back, focus staying on the toggle", async () => {
    renderSessionSummary();
    const earned = page.getByRole("complementary", { name: "Earned today" });
    await expect.element(earned).toBeVisible();
    await expect.poll(shownStreaks).toBe(1);

    await page.getByRole("button", { name: "Collapse sidebar" }).click();

    await expect.poll(() => earned.query()).toBeNull();
    await expect.poll(shownStreaks).toBe(0);
    await expect.element(page.getByRole("button", { name: "Expand sidebar" })).toHaveFocus();

    await page.getByRole("button", { name: "Expand sidebar" }).click();

    await expect.element(earned).toBeVisible();
    await expect.poll(shownStreaks).toBe(1);
    await expect.element(page.getByRole("button", { name: "Collapse sidebar" })).toHaveFocus();
  });

  it("keeps focus on the session summary's heading when a wider window brings the sidebar back", async () => {
    await atViewport({ height: 720, width: 900 }, async () => {
      renderSessionSummary();
      await expect.poll(() => document.activeElement === stepTitle()).toBe(true);
      expect(shownStreaks()).toBe(0);

      await page.viewport(1280, 720);

      await expect.poll(shownStreaks).toBe(1);
      expect(document.activeElement).toBe(stepTitle());
    });
  });
});
