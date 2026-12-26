import { describe, expect, it } from "vitest";
import { type ReportCommentFact, hideNames, toReportComment } from "./report-comment-checks";

const FACTS: ReportCommentFact[] = [
  { id: "test", is: "mark", result: "9 of 10", title: "Ratios test" },
  { how: "working", id: "percent", is: "skill", month: null, name: "Percent of a number" },
];

const say = (sentences: { factIds: string[]; text: string }[]) =>
  toReportComment({ draft: { sentences }, facts: FACTS, name: "Farah" });

describe(toReportComment, () => {
  it("leaves out what no fact of this student backs, such as a reason or somebody else's test", () => {
    expect(
      say([
        { factIds: ["test"], text: "NAME compares ratios with ease." },
        { factIds: [], text: "NAME was often distracted." },
        { factIds: ["fractions-test"], text: "Fractions went well too." },
        {
          factIds: ["percent"],
          text: "Next comes finding a percent of a number — with two steps.",
        },
      ]),
    ).toBe(
      "Farah compares ratios with ease. Next comes finding a percent of a number, with two steps.",
    );
  });

  it("leaves out a number no fact has, and gives nothing when too little is left", () => {
    expect(
      say([
        { factIds: ["test"], text: "NAME compares ratios with ease." },
        { factIds: ["test"], text: "NAME got 98 in the test." },
      ]),
    ).toBeNull();
  });
});

describe(hideNames, () => {
  it("takes the student's names out of a title a teacher typed, and not out of other words", () => {
    expect(
      hideNames({
        names: ["Ana", "Ana Beatriz", "Sá"],
        text: "Pôster de Ana Beatriz, análise e Sá",
      }),
    ).toBe("Pôster de NAME, análise e NAME");
  });
});
