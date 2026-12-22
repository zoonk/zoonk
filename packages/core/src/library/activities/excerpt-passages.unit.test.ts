import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { splitExcerpt } from "./excerpt-passages";
import { validateActivity } from "./validate-activity";

const excerpt =
  "On our coming near them they fired one or two shots, upon which our men rushed in.";

describe(splitExcerpt, () => {
  it("keeps the exact line and occurrence without guessing word boundaries", () => {
    const text = "春の雨\n夜の雨";
    const target = { id: "a", occurrence: 2, target: { reason: "夜の雨" }, text: "雨" };
    const other = { id: "b", text: "雨" };

    const accepts = (passages: object[]) =>
      validateActivity({ ...activityContentFixtures.markText, fields: { excerpt: text, passages } })
        .ok;

    expect(accepts([target, other])).toBe(true);

    expect(splitExcerpt(text, [target, other])).toStrictEqual([
      { passageId: null, text: "春の" },
      { passageId: "b", text: "雨" },
      { passageId: null, text: "\n夜の" },
      { passageId: "a", text: "雨" },
    ]);

    expect(accepts([{ ...target, occurrence: 3 }, other])).toBe(false);
    expect(accepts([{ ...target, text: "雪" }, other])).toBe(false);
    expect(accepts([target, { ...other, text: "夜の雨" }])).toBe(false);
    expect(accepts([target, { ...other, target: target.target }])).toBe(false);
    expect(accepts([other, { id: "c", text: "春" }])).toBe(false);
  });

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
