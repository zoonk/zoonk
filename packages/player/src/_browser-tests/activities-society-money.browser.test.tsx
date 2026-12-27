import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { choiceCheck } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  dragBy,
  expectVerdict,
  focusOn,
  openActivity,
  openActivityToResume,
  press,
  pressOnSlider,
} from "../_test-utils/activity-player";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, explanationStep } from "../preview/preview-steps";

const fixtures = activityContentFixtures;

const timelineQuestion = {
  ...fixtures.timeline,
  check: choiceCheck("Cleopatra lived closer in time to...", [
    ["The Moon landing", true],
    ["The pyramid builders", false],
  ]),
};

const { scenario } = engineModeFixtures.formulaModel;

const putItHere = () => page.getByRole("button", { name: "Put it here" });

function timelineMarks(result: "check" | "x") {
  return document.querySelectorAll(`[data-slot="timeline-event"] .lucide-${result}`);
}

describe("money and society activities", () => {
  it("timeline: with a question, every event goes to its date before the question", async () => {
    openActivity({ content: timelineQuestion, template: "timeline" });
    const event = page.getByRole("slider", { name: "Moon landing" });

    await expect.element(page.getByText("Cleopatra lived closer")).not.toBeInTheDocument();

    await focusOn(event);
    await press("End");
    await putItHere().click();
    await focusOn(page.getByRole("slider", { name: "Cleopatra rules Egypt" }));
    await press("ArrowDown", 9);
    await putItHere().click();

    await page.getByRole("radio", { name: /The Moon landing/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });
});

describe("money and society activities by dragging", () => {
  it("timeline: years cross directly from 1 BCE to 1 CE", async () => {
    openActivity({
      content: {
        ...fixtures.timeline,
        fields: {
          anchors: [{ label: "Treaty", year: -2 }],
          end: 2,
          events: [
            { id: "a", label: "First", year: -1 },
            { id: "b", label: "Second", year: 1 },
          ],
          start: -2,
        },
      },
      template: "timeline",
    });

    const first = page.getByRole("slider", { name: "First" });
    await focusOn(first);
    await press("Home");
    await press("ArrowDown");

    await expect.element(first).toHaveAttribute("aria-valuenow", "-1");

    await press("ArrowDown");

    await expect.element(first).toHaveAttribute("aria-valuenow", "1");
  });

  it("timeline: an event dragged to its place on the line goes to its real date", async () => {
    openActivity({ template: "timeline" });
    const event = page.getByRole("slider", { name: "Moon landing" });

    await expect.element(event).toHaveAttribute("aria-valuetext", expect.stringMatching(/BCE/u));

    await dragBy(event, { x: 0, y: 130 });

    await expect
      .element(event)
      .toHaveAttribute("aria-valuetext", expect.stringMatching(/ CE|\u00A0CE/u));

    await putItHere().click();

    await expect.element(page.getByText(/^1969\sCE/u).first()).toBeVisible();
  });
});

describe("money and society activities with a keyboard only", () => {
  it("timeline: an event thousands of years off says which way to go and stays to be moved", async () => {
    openActivity({ template: "timeline" });
    const event = page.getByRole("slider", { name: "Moon landing" });
    await focusOn(event);
    await press("Home");
    await focusOn(putItHere());
    await press("Enter");

    await expect.element(page.getByText("It happened later")).toBeVisible();
    await expect.element(event).toHaveAccessibleDescription("Incorrect");

    await focusOn(event);
    await press("End");
    await focusOn(putItHere());
    await press("Enter");

    await expect.element(page.getByRole("slider", { name: "Cleopatra rules Egypt" })).toBeVisible();
  });

  it("timeline", async () => {
    openActivity({ template: "timeline" });
    await focusOn(page.getByRole("slider", { name: "Moon landing" }));
    await press("End");
    await press("Enter");

    await focusOn(page.getByRole("slider", { name: "Cleopatra rules Egypt" }));
    await press("ArrowDown", 9);
    await press("Enter");
    await expectVerdict("Correct!");
  });

  it("map explorer: every clue is read before its question", async () => {
    openActivity({ template: "mapExplorer" });
    const goOn = page.getByRole("button", { name: "Continue" });
    await focusOn(page.getByRole("button", { name: "Broad Street pump" }));
    await press("Enter");

    await expect.element(page.getByText(/Most of the deaths were in houses/u)).toBeVisible();
    await expect.element(goOn).toBeDisabled();

    await focusOn(page.getByRole("button", { name: "Brewery on Broad Street" }));
    await press("Enter");
    await focusOn(page.getByRole("button", { name: "Poland Street workhouse" }));
    await press("Enter");
    await focusOn(goOn);
    await press("Enter");

    await expect.element(page.getByRole("radio").first()).toBeVisible();

    await press("1");
    await focusOn(page.getByRole("button", { name: "Check" }));
    await press("Enter");
    await expectVerdict("Correct!");
  });
});

describe("money and society activities reopened from their saved answer", () => {
  it("formula model what-ifs: the checked inputs come back, so the right answer sits on the curve", async () => {
    const { reopenSaved } = openActivityToResume(scenario);
    await page.getByRole("switch", { name: "Rent goes up $500" }).click();
    await pressOnSlider("Price per cup", "ArrowRight", 2);
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect
      .element(page.getByRole("switch", { name: "Rent goes up $500" }))
      .toHaveAttribute("aria-checked", "true");

    await expect
      .element(page.getByRole("slider", { name: "Price per cup" }))
      .toHaveAttribute("aria-valuenow", "4");

    await expect.element(page.getByText("$1,500 before", { exact: true })).toBeVisible();
  });

  it("timeline: earlier order-only results have marks without made-up guesses", async () => {
    const lesson = buildLesson([
      activityStep({ content: fixtures.timeline }),
      explanationStep({ text: "Next.", title: "Next" }),
      activityStep({ content: fixtures.categorize }),
    ]);

    const saved = [
      runAnswer({
        answer: { answer: { ids: ["cleo", "moon"], kind: "order" }, kind: "activity" },
        stepId: lesson.steps[0]!.id,
      }),
    ];

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        startLesson: () => Promise.resolve(startedRun({ answers: saved })),
      }),
      lesson,
      resume: saved,
    });

    await expect.element(page.getByRole("heading", { name: "Next" })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.poll(() => timelineMarks("check")).toHaveLength(2);
    await expect.element(page.getByText(/Your guess:/u)).not.toBeInTheDocument();
  });

  it("timeline: every event is at its date on return", async () => {
    const { reopenSaved } = openActivityToResume(fixtures.timeline);
    await focusOn(page.getByRole("slider", { name: "Moon landing" }));
    await press("End");
    await putItHere().click();
    await focusOn(page.getByRole("slider", { name: "Cleopatra rules Egypt" }));
    await press("ArrowDown", 9);
    await putItHere().click();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect
      .element(page.getByRole("slider", { name: "Moon landing" }))
      .toHaveAttribute("aria-valuetext", "1969\u00A0CE");

    await expect.poll(() => timelineMarks("check")).toHaveLength(2);
    expect(timelineMarks("x")).toHaveLength(0);
  });
});
