import { describe, expect, it } from "vitest";
import { findWritingTaskProblems } from "./writing-task-checks";
import { type WrittenTask } from "./writing-task-schema";

const TASK: WrittenTask = {
  kind: "opinion",
  request: "Write to the principal. Say which plan you’d choose and why, in two paragraphs.",
  texts: [
    { from: "ours", text: "Two classes tried it.", title: "What they tried" },
    { from: "shelf", number: 2 },
  ],
  title: "One recess or two?",
};

const check = (change: Partial<WrittenTask>, stage: "children" | null = null) =>
  findWritingTaskProblems({ shelfSize: 2, stage, task: { ...TASK, ...change } }).map(
    ({ piece, stops }) => [piece, stops],
  );

const shelf = (number: number) => ({ from: "shelf" as const, number });

describe(findWritingTaskProblems, () => {
  it("lets through one a class could be given", () => {
    expect(check({})).toStrictEqual([]);
  });

  it("stops one with a text nobody has, the same one twice, none or too many", () => {
    expect(check({ texts: [shelf(3)] })).toStrictEqual([["texts", true]]);
    expect(check({ texts: [shelf(1), shelf(1)] })).toStrictEqual([["texts", true]]);
    expect(check({ texts: [] })).toStrictEqual([["texts", true]]);
    expect(check({ texts: [...TASK.texts, shelf(1)] })).toStrictEqual([["texts", true]]);
  });

  it("stops one that sends a class to a site, or asks for nothing", () => {
    expect(check({ request: "Read www.example.org first." })).toStrictEqual([["request", true]]);
    expect(check({ request: " " })).toStrictEqual([["request", true]]);
  });

  it("sends a long text back once, by how old its readers are, and never stops it", () => {
    const text = "One more word here. ".repeat(50);
    const texts = [{ from: "ours" as const, text, title: "Long" }];

    expect(check({ texts })).toStrictEqual([]);
    expect(check({ texts }, "children")).toStrictEqual([["texts", false]]);
  });
});
