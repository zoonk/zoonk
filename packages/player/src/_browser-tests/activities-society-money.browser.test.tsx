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
  dragOnto,
  expectCount,
  expectVerdict,
  focusOn,
  openActivity,
  openActivityToResume,
  press,
  pressOnSlider,
  valueInput,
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

function chainNode(name: string) {
  return page.getByRole("button", { exact: true, name });
}

const timelineQuestion = {
  ...fixtures.timeline,
  check: choiceCheck("Cleopatra lived closer in time to...", [
    ["The Moon landing", true],
    ["The pyramid builders", false],
  ]),
};

const chainQuestion = {
  ...fixtures.causeEffectChain,
  check: choiceCheck("Why did the storms get so bad?", [
    ["Plowing and drought together", true],
    ["Only the drought", false],
  ]),
};

const { scenario } = engineModeFixtures.formulaModel;
const { breakEven } = engineModeFixtures.lineCrossing;

function timelineMarks(result: "check" | "x") {
  return document.querySelectorAll(`[data-slot="timeline-event"] .lucide-${result}`);
}

describe("money and society activities", () => {
  it("ruleBoard changes the quoted rule independently of the question", async () => {
    openActivity({ template: "ruleBoard" });

    await expect.element(page.getByText("Weekend rule doesn’t apply")).toBeVisible();

    await page.getByRole("button", { name: "Saturday" }).click();

    await expect.element(page.getByText("Weekend rule applies")).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Check" })).toBeDisabled();
  });

  it("formulaModel-shapes replaces the ring with two bands at the lengthwise cut", async () => {
    openActivity({ content: engineModeFixtures.formulaModel.shapes, template: "formulaModel" });
    await pressOnSlider("Cut angle", "ArrowRight", 1);

    await expect.element(page.getByRole("img", { name: /one ring/u })).toBeVisible();

    await pressOnSlider("Cut angle", "ArrowRight", 1);

    await expect.element(page.getByRole("img", { name: /separate bands/u })).toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("line crossing: moving the cost line up gives the new break-even", async () => {
    openActivity({ content: breakEven, template: "lineCrossing" });

    await expect.element(page.getByRole("slider", { name: "Move the line Cost" })).toBeVisible();

    const plot = document.querySelector('[data-slot="activity-plot"]');

    expect(
      [...(plot?.querySelectorAll("text") ?? [])].map((text) => text.textContent),
    ).toStrictEqual(expect.arrayContaining(["0", "100", "200", "300", "2,000", "4,000"]));

    await pressOnSlider("Move the line Cost", "ArrowUp", 4);

    await expect.element(page.getByText("Lamps sold: up", { exact: true })).toBeVisible();
    await expect.element(valueInput()).toHaveValue("250");

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("timeline: with a question, the real dates show before answering", async () => {
    openActivity({ content: timelineQuestion, template: "timeline" });
    await page.getByRole("button", { name: "Place Moon landing on the timeline" }).click();
    await page.getByRole("button", { name: "Place Cleopatra rules Egypt on the timeline" }).click();

    await page.getByRole("button", { name: "Show the real dates" }).click();

    await expect.element(page.getByText("about 2,000 years")).toBeVisible();

    await page.getByRole("radio", { name: /The Moon landing/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });
});

describe("money and society activities by dragging", () => {
  it("timeline: fine adjustments cross directly from 1 BCE to 1 CE", async () => {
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

    await page.getByRole("button", { name: "Place First on the timeline" }).click();
    await page.getByRole("button", { name: /First · 1\sBCE/u }).click();
    await page.getByRole("button", { name: "Place Second on the timeline" }).click();
    await press("ArrowUp");

    await expect
      .element(page.getByRole("slider", { name: "Second" }))
      .toHaveAttribute("aria-valuenow", "-1");

    await page.getByRole("button", { name: /Second · 1\sCE/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("timeline: dragging an event onto the axis places it where it's dropped", async () => {
    openActivity({ template: "timeline" });
    const figure = page.getByRole("figure");

    await expect.element(figure).toBeVisible();

    const track = page.elementLocator(
      figure.element().querySelector('[data-slot="timeline-track"]')!,
    );

    await dragOnto(
      page.getByRole("button", { name: "Place Moon landing on the timeline" }),
      track,
      { targetPosition: { x: track.element().getBoundingClientRect().width / 2, y: 40 } },
    );

    const placed = page.getByRole("slider", { name: "Moon landing" });

    await expect.element(placed).toBeVisible();
    await expect.element(placed).toHaveAttribute("aria-valuetext", expect.stringMatching(/BCE/u));
  });

  it("line crossing: dragging the supply handle left raises the price", async () => {
    openActivity({ template: "lineCrossing" });
    await dragBy(page.getByRole("slider", { name: "Move the line Supply" }), { x: -60, y: 0 });

    await expect.element(page.getByText("Price per dozen: up", { exact: true })).toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
  });
});

describe("money and society activities with a keyboard only", () => {
  it("timeline rejects the right order thousands of years off", async () => {
    openActivity({ template: "timeline" });
    await page.getByRole("button", { name: "Place Moon landing on the timeline" }).click();
    await press("Home");
    await press("ArrowDown", 20);
    await page.getByRole("button", { name: "Place Cleopatra rules Egypt on the timeline" }).click();
    await press("Home");

    await expect
      .element(page.getByRole("slider", { name: "Moon landing" }))
      .toHaveAttribute("aria-valuenow", "-2000");

    await expect
      .element(page.getByRole("slider", { name: "Cleopatra rules Egypt" }))
      .toHaveAttribute("aria-valuenow", "-3000");

    await checkActivity();

    await expect.poll(() => timelineMarks("x").length).toBe(2);

    await expect
      .element(page.getByRole("slider", { name: "Moon landing" }))
      .toHaveAccessibleDescription("Incorrect");

    await expectVerdict("Not quite");
  });

  it("timeline", async () => {
    openActivity({ template: "timeline" });
    await focusOn(page.getByRole("button", { name: "Place Moon landing on the timeline" }));
    await press("Enter");

    await expect.element(page.getByRole("slider", { name: "Moon landing" })).toHaveFocus();

    await press("End");
    await press("Tab");
    await press("Enter");

    await expect.element(page.getByRole("slider", { name: "Cleopatra rules Egypt" })).toHaveFocus();

    await press("ArrowDown", 9);
    await press("Enter");
    await expectVerdict("Correct!");
  });

  it("map explorer", async () => {
    openActivity({ template: "mapExplorer" });
    await focusOn(page.getByRole("button", { name: "Broad Street pump" }));
    await press("Enter");

    await expect.element(page.getByText(/Most of the deaths were in houses/u)).toBeVisible();

    await press("1");
    await focusOn(page.getByRole("button", { name: "Check" }));
    await press("Enter");
    await expectVerdict("Correct!");
  });

  it("cause and effect", async () => {
    openActivity({ template: "causeEffectChain" });
    const plow = chainNode("1920 Prairie plowed for wheat");
    const drought = chainNode("1931 Years of drought");
    const dust = chainNode("1934 Dust storms");

    await focusOn(plow);
    await press("Enter");
    await focusOn(dust);
    await press("Enter");
    await focusOn(drought);
    await press("Enter");
    await press("Escape");

    await expect.element(page.getByText("Pick a cause, then pick what it led to.")).toBeVisible();

    await press("Enter");
    await focusOn(dust);
    await press("Enter");

    await expect.element(page.getByText("2 of 2 links")).toBeVisible();

    await focusOn(page.getByRole("button", { name: "Check" }));
    await press("Enter");
    await expectVerdict("Correct!");
  });

  it("source comparison", async () => {
    openActivity({ template: "sourceComparison" });
    await focusOn(page.getByRole("checkbox", { name: "The regulars fired on us" }));
    await press("Space");
    await press("Tab");
    await press("Tab");
    await press("Enter");

    await expect
      .element(page.getByRole("checkbox", { name: "the rebels fired first" }))
      .toHaveAttribute("aria-checked", "true");

    await focusOn(page.getByRole("button", { name: "Check" }));
    await press("Enter");
    await expectVerdict("Correct!");
  });
});

describe("money and society activities reopened from their saved answer", () => {
  it("source comparison with a question: the passages to mark show, and nothing is called missed", async () => {
    const { reopenSaved } = openActivityToResume({
      ...fixtures.sourceComparison,
      check: choiceCheck("Why do they disagree?", [
        ["Each writer blames the other side", true],
        ["One of them wasn't there", false],
      ]),
    });

    await page.getByRole("checkbox", { name: "The regulars fired on us" }).click();
    await page.getByRole("radio", { name: /Each writer blames the other side/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect
      .element(page.getByRole("checkbox", { name: "The regulars fired on us" }))
      .toBeChecked();

    await expect
      .element(page.getByRole("checkbox", { name: "the rebels fired first" }))
      .toBeChecked();

    await expect.element(page.getByText("What to mark", { exact: true })).toBeInTheDocument();
    await expect.element(page.getByText("Missed", { exact: true })).not.toBeInTheDocument();

    await expect
      .element(page.getByText(/What to mark: The regulars fired on us; the rebels fired first\./u))
      .toBeInTheDocument();
  });

  it("cause and effect with a question: the whole chain shows as how they connect", async () => {
    const { reopenSaved } = openActivityToResume(chainQuestion);
    await chainNode("1920 Prairie plowed for wheat").click();
    await chainNode("1934 Dust storms").click();
    await page.getByRole("radio", { name: /Plowing and drought together/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    const chain = page.getByRole("list", { name: "How they connect" });

    await expect.element(chain).toBeVisible();

    await expectCount(chain.getByRole("listitem"), 2);
  });

  it("source comparison: the marked passages are still marked", async () => {
    const { reopenSaved } = openActivityToResume(fixtures.sourceComparison);
    await page.getByRole("checkbox", { name: "The regulars fired on us" }).click();
    await page.getByRole("checkbox", { name: "the rebels fired first" }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect
      .element(page.getByRole("checkbox", { name: "The regulars fired on us" }))
      .toBeChecked();

    await expect
      .element(page.getByRole("checkbox", { name: "the rebels fired first" }))
      .toBeChecked();

    await expect.element(page.getByText("Missed", { exact: true })).not.toBeInTheDocument();
  });

  it("cause and effect: the links made are still there", async () => {
    const { reopenSaved } = openActivityToResume(fixtures.causeEffectChain);
    await chainNode("1920 Prairie plowed for wheat").click();
    await chainNode("1934 Dust storms").click();
    await chainNode("1931 Years of drought").click();
    await chainNode("1934 Dust storms").click();
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect.element(page.getByText("2 of 2 links")).toBeVisible();
  });

  it("unit circle: the wheel comes back at the angle it was checked at", async () => {
    const { reopenSaved } = openActivityToResume(fixtures.unitCircle);
    await pressOnSlider("Point on the circle", "ArrowRight", 6);
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect
      .element(page.getByRole("slider", { name: "Point on the circle" }))
      .toHaveAttribute("aria-valuetext", expect.stringContaining("30°"));
  });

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

  it("distribution explorer: the handles come back where the answer was read", async () => {
    const { reopenSaved } = openActivityToResume(fixtures.distributionExplorer);
    await pressOnSlider("Lower handle", "ArrowLeft", 4);
    await pressOnSlider("Upper handle", "ArrowRight", 4);
    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect.element(page.getByText("IQ score from 70 to 130", { exact: true })).toBeVisible();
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

  it("timeline: keeps the actual guesses and their marks on return", async () => {
    const { reopenSaved } = openActivityToResume(fixtures.timeline);
    await page.getByRole("button", { name: "Place Moon landing on the timeline" }).click();
    await press("End");
    await page.getByRole("button", { name: "Place Cleopatra rules Egypt on the timeline" }).click();
    await press("ArrowDown", 9);
    const cleo = page.getByRole("slider", { name: "Cleopatra rules Egypt" });

    await expect.element(cleo).toHaveAttribute("aria-valuenow", "-50");

    await expect
      .poll(() => cleo.element().closest('[data-slot="timeline-event"]')?.getAnimations().length)
      .toBe(0);

    await dragBy(cleo, { x: 18, y: 0 });

    await expect.element(cleo).toHaveAttribute("aria-valuenow", "-50");

    await checkActivity();
    await expectVerdict("Correct!");
    await reopenSaved();

    await expect
      .element(page.getByRole("slider", { name: "Moon landing" }))
      .toHaveAttribute("aria-valuetext", "1969\u00A0CE. Your guess: 2000\u00A0CE");

    await expect.poll(() => timelineMarks("check")).toHaveLength(2);
    expect(timelineMarks("x")).toHaveLength(0);
  });
});
