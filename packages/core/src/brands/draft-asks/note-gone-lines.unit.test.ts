import { describe, expect, it } from "vitest";
import { summarizeTextChange } from "../../library/sources/text-change";
import { findGone } from "./note-gone-lines";

describe("a lesson whose page changed", () => {
  it("names only the lines it quotes that are gone", () => {
    const change = summarizeTextChange({
      current: "npx marlowick send --to ana\nPress Send.\n});",
      previous: "npx marlowick mail ana\nPress Send.\nOpen Drafts first.\n}",
    });

    const lesson = [
      { text: "Send it.\n\n```bash\nnpx marlowick mail ana\n```" },
      { text: "Press Send." },
    ];

    expect(findGone({ change: change ?? "", contents: lesson })).toStrictEqual([
      "npx marlowick mail ana",
    ]);
  });
});
