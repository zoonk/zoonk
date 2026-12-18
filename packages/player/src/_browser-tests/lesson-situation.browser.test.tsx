import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { choiceCheck } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, contentStep, explanationStep } from "../preview/preview-steps";

const RULE = "A cut for an unpaid bill can't start on a Friday.";
const SOURCE = "Law 8,987/1995, art. 6, § 4";

const context = explanationStep({ text: `A cut notice names the reason and the day. ${RULE}` });

function options(order: "decided" | "reopened") {
  const change = {
    consequence: {
      kind: "quoted",
      quote: { limit: "decides only the day", source: SOURCE, text: RULE },
      text: "The day moves to Monday.",
    },
    id: order === "decided" ? "a" : "b",
    isCorrect: true,
    text: "Move the day",
  };

  const keep = {
    consequence: {
      kind: "quoted",
      quote: { limit: "decides only the day", source: SOURCE, text: RULE },
      text: "The rule applies here too, so the notice goes back.",
    },
    id: order === "decided" ? "b" : "a",
    isCorrect: false,
    text: "Keep Friday",
  };

  return order === "decided" ? [change, keep] : [keep, change];
}

function decision(order: "decided" | "reopened", question: string, replays?: number) {
  return contentStep("hook", {
    content: {
      context: "| Reason | Cut day |\n| --- | --- |\n| Late bill | Friday |",
      options: options(order),
      question,
      reveal: "The day moves to Monday.",
      situation: replays === undefined ? {} : { replays },
      variant: "guess",
    },
  });
}

function next() {
  return page.getByRole("button", { name: /^Continue/u }).click();
}

describe("a lesson's situation", () => {
  it("shows what the move causes with no verdict, then reopens it with the last move marked", async () => {
    const lesson = buildLesson([
      context,
      decision("decided", "Review Marília's notice. Does Friday need to change?"),
      explanationStep({ text: "The rule decides the day, never whether the cut happens." }),
      decision("reopened", "Change only the move you made.", 1),
    ]);

    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });

    await next();

    await expect.element(page.getByText("Late bill")).toBeVisible();
    await expect.element(page.getByText("Just a guess, it doesn’t count")).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: /^See result/u })).toBeDisabled();

    await page.getByRole("radio", { name: "Keep Friday" }).click();
    await page.getByRole("button", { name: /^See result/u }).click();

    const band = page.getByRole("region", { name: "Answer feedback" });

    await expect.element(band.getByText("The rule applies here too")).toBeVisible();
    await expect.element(band.getByText("Keep Friday")).not.toBeInTheDocument();
    await expect.element(band.getByText(RULE)).toBeVisible();
    await expect.element(band.getByText(`${SOURCE} · decides only the day`)).toBeVisible();
    await expect.element(band.getByText(/Here’s the answer|Good guess/u)).not.toBeInTheDocument();

    await next();
    await next();

    const lastMove = page.getByRole("radio", { name: /Keep Friday.*Last time/u });

    await expect.element(page.getByText("Change only the move you made.")).toBeVisible();
    await expect.element(lastMove).toBeVisible();

    await page.getByRole("radio", { name: /^Move the day/u }).click();
    await page.getByRole("button", { name: /^See result/u }).click();

    await expect.element(band.getByText("The day moves to Monday.")).toBeVisible();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("shows what the learner's own rule gives as it's built, and moves on with no verdict or with Not now", async () => {
    const content = { ...activityContentFixtures.slots, situation: {} };
    const lesson = buildLesson([activityStep({ content }), context, activityStep({ content })]);
    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });

    const forward = page.getByRole("button", { name: /^Continue/u });

    await expect.element(forward).toBeDisabled();

    await page.getByRole("button", { name: /She handed him/u }).click();
    await page.getByRole("button", { name: /I need it/u }).click();

    await expect.element(page.getByText("Giving him the keys shows permission.")).toBeVisible();
    await expect.element(page.getByText("She needs to keep the van.")).toBeVisible();

    await forward.click();

    await expect
      .element(page.getByText(/Not quite|Correct!|Saved to your mistakes/u))
      .not.toBeInTheDocument();

    await expect.element(page.getByText("A cut notice names the reason")).toBeVisible();

    await next();
    await page.getByRole("button", { name: "Not now" }).click();

    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("lets the learner keep a rule that comes prefilled, showing what it gives", async () => {
    const { fields } = activityContentFixtures.slots;

    const content = {
      ...activityContentFixtures.slots,
      fields: {
        ...fields,
        slots: fields.slots.map((slot, index) => ({ ...slot, initial: slot.cards[index]?.id })),
      },
      situation: {},
    };

    const lesson = buildLesson([activityStep({ content }), context]);
    renderLessonPlayer({ adapters: buildAdapters(lesson), lesson });

    await expect.element(page.getByText("Giving him the keys shows permission.")).toBeVisible();

    await next();

    await expect.element(page.getByText("A cut notice names the reason")).toBeVisible();
  });

  it("lets a decision's options set the drawing, with no slider beside them and no verdict", async () => {
    const content = {
      ...engineModeFixtures.formulaModel.shapes,
      check: choiceCheck("Which cut do you make?", [
        ["Cut straight across", false, 0],
        ["Cut along the tube", true, 90],
      ]),
      situation: {},
    };

    const wayBack = { ...content, prompt: "Try the other cut.", situation: { replays: 0 } };
    const lesson = buildLesson([activityStep({ content }), activityStep({ content: wayBack })]);
    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });

    await expect.element(page.getByText("The two outlines form one ring.")).toBeInTheDocument();
    await expect.element(page.getByRole("slider")).not.toBeInTheDocument();

    await page.getByRole("radio", { name: /Cut along the tube/u }).click();

    await expect.element(page.getByText("The cut shows two separate bands.")).toBeInTheDocument();

    await page.getByRole("button", { exact: true, name: "See result" }).click();

    await expect.element(page.getByText(/Correct!|Not quite/u)).not.toBeInTheDocument();
    await expect.element(page.getByText("The cut shows two separate bands.")).toBeInTheDocument();

    await next();

    await expect
      .element(page.getByRole("radio", { name: /Cut along the tube.*Last time/u }))
      .toBeVisible();

    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("never sends a situation's activity move to be checked or shows it right or wrong", async () => {
    const content = { ...activityContentFixtures.ruleBoard, situation: {} };
    const lesson = buildLesson([activityStep({ content })]);
    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });

    await page.getByRole("radio", { name: "No" }).click();
    await page.getByRole("button", { exact: true, name: "See result" }).click();

    const band = page.getByRole("region", { name: "Answer feedback" });

    await expect.element(band.getByText("The rule lists Sunday.")).toBeVisible();
    await expect.element(band.getByText(/Not quite|Correct!/u)).not.toBeInTheDocument();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });
});
