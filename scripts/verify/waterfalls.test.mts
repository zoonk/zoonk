import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type ChangedFile } from "./diff-audit.mts";
import { auditWaterfalls, findWaterfalls } from "./waterfalls.mts";

const PATH = "packages/core/src/today.ts";

function waterfallLines(source: string, added = source.split("\n").map((_, index) => index + 1)) {
  const file: ChangedFile = {
    added: added.map((line) => ({ line, text: source.split("\n")[line - 1] ?? "" })),
    created: false,
    path: PATH,
    removed: [],
  };

  return auditWaterfalls([file], () => source).flatMap((flag) => flag.lines);
}

describe("finding waterfalls", () => {
  it("leaves an await that uses the previous result, destructured names included", () => {
    const source = [
      "export async function load() {",
      "  const { user } = await getSession();",
      "  const goals = await listGoals(user.id);",
      "  const [first] = await Promise.all(goals.map((goal) => readPlan(goal.id)));",
      "  const more = await readC({ id: first.id });",
      "  return more;",
      "}",
    ].join("\n");

    assert.deepEqual(waterfallLines(source), []);
  });

  it("leaves bare awaits, whose order is usually the point", () => {
    const source = [
      "export async function Seed() {",
      "  await navigation();",
      "  const summary = await getLearnerSummary();",
      "  await save(summary);",
      "  return summary;",
      "}",
    ].join("\n");

    assert.deepEqual(findWaterfalls(PATH, source), []);
  });

  it("leaves a transaction's statements, which run one at a time on its connection", () => {
    const source = [
      "export async function save(tx: Transaction) {",
      "  const plan = await tx.orm.public.Plan.where({ id: PLAN_ID }).first();",
      "  const items = await tx.orm.public.PlanItem.where({ planId: PLAN_ID }).all();",
      "  return { items, plan };",
      "}",
    ].join("\n");

    assert.deepEqual(waterfallLines(source), []);
  });

  it("counts only the lines the change adds", () => {
    const source = [
      "export async function load() {",
      "  const a = await readA();",
      "  const b = await readB();",
      "  return { a, b };",
      "}",
    ].join("\n");

    const secondAwait = source.split("\n").findIndex((line) => line.includes("readB")) + 1;

    const others = source
      .split("\n")
      .map((_, index) => index + 1)
      .filter((line) => line !== secondAwait);

    assert.deepEqual(waterfallLines(source, others), []);
    assert.deepEqual(waterfallLines(source, [secondAwait]), [secondAwait]);
  });
});
