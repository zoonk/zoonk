import { describe, expect, it } from "vitest";
import { splitExcerpt } from "./excerpt-passages";

const excerpt =
  "On our coming near them they fired one or two shots, upon which our men rushed in.";

describe(splitExcerpt, () => {
  it("splits an excerpt into plain text and passages in reading order", () => {
    const segments = splitExcerpt(excerpt, [
      { id: "rushed", text: "our men rushed in" },
      { id: "shots", text: "they fired one or two shots" },
    ]);

    expect(segments).toStrictEqual([
      { passageId: null, text: "On our coming near them " },
      { passageId: "shots", text: "they fired one or two shots" },
      { passageId: null, text: ", upon which " },
      { passageId: "rushed", text: "our men rushed in" },
      { passageId: null, text: "." },
    ]);

    expect(segments.map((segment) => segment.text).join("")).toBe(excerpt);
  });

  it("leaves out passages that aren't in the excerpt and later overlapping ones", () => {
    const segments = splitExcerpt(excerpt, [
      { id: "missing", text: "a volley" },
      { id: "shots", text: "fired one or two" },
      { id: "overlap", text: "two shots, upon" },
    ]);

    expect(segments.map((segment) => segment.passageId)).toStrictEqual([null, "shots", null]);
  });
});
