import { describe, expect, it } from "vitest";
import { challengePlanFixture } from "./_test-utils/challenge-plan";
import { assembleChallengeCase, draftEmptyScript } from "./assemble-challenge-case";

function resultPanel(value: string) {
  return { metrics: [{ label: "Result", note: null, value }], note: null, title: null };
}

describe(assembleChallengeCase, () => {
  it("joins the script to the plan by id and keeps the plan's graph", () => {
    const plan = challengePlanFixture();
    const script = draftEmptyScript(plan);

    const reordered = {
      ...script,
      decisions: script.decisions
        .toReversed()
        .map((decision) => ({ ...decision, choices: decision.choices.toReversed() })),
    };

    const { missing, written } = assembleChallengeCase({ plan, script: reordered });

    expect(missing).toStrictEqual([]);
    expect(written.startNodeId).toBe("start");

    expect(
      written.nodes.map((node) => [
        node.id,
        node.choices.map((choice) => [choice.id, choice.quality, choice.next]),
      ]),
    ).toStrictEqual([
      [
        "start",
        [
          ["check", "strong", "report"],
          ["skip", "weak", "report"],
        ],
      ],
      [
        "report",
        [
          ["plain", "strong", "sent"],
          ["short", "fair", "unclear"],
        ],
      ],
    ]);
  });

  it("gives a time jump only to the choices the plan lets time pass on", () => {
    const plan = challengePlanFixture();
    const script = draftEmptyScript(plan);

    const panel = {
      metrics: [{ label: "Result", note: null, value: "p = 0.21" }],
      note: null,
      title: null,
    };

    const { written } = assembleChallengeCase({
      plan,
      script: {
        ...script,
        decisions: script.decisions.map((decision) => ({
          ...decision,
          choices: decision.choices.map((choice) => ({ ...choice, panel })),
        })),
      },
    });

    const jumps = written.nodes.flatMap((node) =>
      node.choices.map((choice) => [choice.id, choice.timeJump]),
    );

    expect(jumps).toStrictEqual([
      ["check", { label: "One hour later", panel }],
      ["skip", null],
      ["plain", null],
      ["short", null],
    ]);
  });

  it("shows one panel on every choice that waits as long and makes the same facts known", () => {
    const base = challengePlanFixture();
    const [start, ...rest] = base.decisions;

    if (!start) {
      throw new Error("The fixture needs a decision");
    }

    const plan = {
      ...base,
      decisions: [
        {
          ...start,
          choices: start.choices.map((choice) => ({
            ...choice,
            establishes: ["test"],
            timePasses: "One hour later",
          })),
        },
        ...rest,
      ],
    };

    const script = draftEmptyScript(plan);

    const { written } = assembleChallengeCase({
      plan,
      script: {
        ...script,
        decisions: script.decisions.map((decision) => ({
          ...decision,
          choices: decision.choices.map((choice, index) => ({
            ...choice,
            panel:
              decision.id === "start" ? resultPanel(index === 0 ? "p = 0.21" : "p = 0.2") : null,
          })),
        })),
      },
    });

    expect(written.nodes[0]?.choices.map((choice) => choice.timeJump)).toStrictEqual([
      { label: "One hour later", panel: resultPanel("p = 0.21") },
      { label: "One hour later", panel: resultPanel("p = 0.21") },
    ]);
  });

  it("reports what the script left out and drops what the plan doesn't have", () => {
    const plan = challengePlanFixture();
    const script = draftEmptyScript(plan);
    const [first] = script.decisions;

    if (!first) {
      throw new Error("The fixture needs a decision");
    }

    const { missing, written } = assembleChallengeCase({
      plan,
      script: {
        ...script,
        decisions: [{ ...first, choices: first.choices.filter((choice) => choice.id !== "skip") }],
        endings: script.endings.filter((ending) => ending.id !== "unclear"),
      },
    });

    expect(missing).toStrictEqual(['choice "start.skip"', 'decision "report"', 'ending "unclear"']);
    expect(written.nodes.map((node) => node.id)).toStrictEqual(["start"]);
  });
});
