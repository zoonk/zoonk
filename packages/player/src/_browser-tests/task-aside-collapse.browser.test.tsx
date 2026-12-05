import { LearnProvider } from "@zoonk/learn/learn-provider";
import { WritingScreen } from "@zoonk/learn/writing/writing-screen";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { SIDEBAR_STATE } from "@zoonk/ui/components/sidebar";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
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
});
