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
  expectCount,
  expectVerdict,
  focusOn,
  openActivity,
  openActivityToResume,
  press,
  pressOnSlider,
  readTheQuestion,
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

const putItHere = () => page.getByRole("button", { name: "Put it here" });

function timelineMarks(result: "check" | "x") {
  return document.querySelectorAll(`[data-slot="timeline-event"] .lucide-${result}`);
}

describe("money and society activities", () => {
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

  it("line crossing: dragging the supply handle left raises the price", async () => {
    openActivity({ template: "lineCrossing" });
    await dragBy(page.getByRole("slider", { name: "Move the line Supply" }), { x: -60, y: 0 });

    await expect.element(page.getByText("Price per dozen: up", { exact: true })).toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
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
    await readTheQuestion();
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

    await expect.element(drought).toHaveAttribute("aria-pressed", "false");

    await press("Enter");
    await focusOn(dust);
    await press("Enter");

    await expect
      .poll(() => page.getByRole("list", { name: "Your links" }).getByRole("listitem").elements())
      .toHaveLength(2);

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

    await expect
      .poll(() => page.getByRole("list", { name: "Your links" }).getByRole("listitem").elements())
      .toHaveLength(2);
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
