import { describe, expect, it } from "vitest";
import { markLine, moveMarks } from "./code-marks";

const before = "one\ntwo\nthree\nfour\nfive";

describe("lines someone marked", () => {
  it("join the ones beside them, and split where one is taken out", () => {
    const marked = markLine([{ from: 2, to: 3 }], { line: 4, since: null });

    expect(marked).toStrictEqual([{ from: 2, to: 4 }]);

    expect(markLine(marked, { line: 3, since: null })).toStrictEqual([
      { from: 2, to: 2 },
      { from: 4, to: 4 },
    ]);
  });

  it("go from the last one pressed to this one", () => {
    expect(markLine([{ from: 2, to: 2 }], { line: 5, since: 2 })).toStrictEqual([
      { from: 2, to: 5 },
    ]);
  });

  it.each([
    ["a line goes in over them", `zero\n${before}`, [{ from: 4, to: 5 }]],
    ["a line goes out over them", "two\nthree\nfour\nfive", [{ from: 2, to: 3 }]],
    ["one of them is written again", "one\ntwo\nTHREE\nfour\nfive", [{ from: 3, to: 4 }]],
    ["one of them goes", "one\ntwo\nfour\nfive", [{ from: 3, to: 3 }]],
    ["a line goes in under them", `${before}\nsix`, [{ from: 3, to: 4 }]],
    ["it's all taken out", "", []],
  ])("stay where they are when %s", (_name, after, marked) => {
    expect(moveMarks([{ from: 3, to: 4 }], { after, before })).toStrictEqual(marked);
  });
});
