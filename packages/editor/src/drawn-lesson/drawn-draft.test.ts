import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { describe, expect, it } from "vitest";
import {
  NO_DRAFT,
  findProblems,
  isDraftEmpty,
  readDraft,
  sayLine,
  sayOnPicture,
} from "./drawn-draft";

const text = { at: "cases.0.text", role: "text" as const, text: "Money goes back up to day 30." };

const detail = {
  drawing: { shapes: [{ kind: "text", text: "day 30" }] },
  map: [],
  screens: [{ lines: [text] }],
  version: 1,
} as unknown as DrawnDetail;

const findAt = (said: string) => findProblems(sayLine(NO_DRAFT, text, said), detail).get(text.at);

describe("what somebody is changing on a drawn lesson", () => {
  it("is no change once typed back to what it says", () => {
    const typed = sayLine(NO_DRAFT, text, "Money goes back");

    expect(isDraftEmpty(typed)).toBe(false);
    expect(isDraftEmpty(sayLine(typed, text, text.text))).toBe(true);
    expect(isDraftEmpty(sayOnPicture(NO_DRAFT, "day 30", " day 30 "))).toBe(true);
  });

  it("can't go live with a number its picture doesn't show, or with nothing in it", () => {
    expect(findAt("Money goes back up to day 45.")).toStrictEqual({ kind: "number", number: "30" });
    expect(findAt(" ")).toStrictEqual({ kind: "empty" });
    expect(findAt("You get it back for 30 days.")).toBeUndefined();
  });

  it("keeps what somebody typed over a line that changed meanwhile, and says what it was", () => {
    const typed = sayLine(NO_DRAFT, text, "My words");
    const changed = { ...detail, screens: [{ lines: [{ ...text, text: "Their words" }] }] };

    expect(readDraft(typed, changed).said).toStrictEqual({
      [text.at]: { text: "My words", was: text.text },
    });

    expect(isDraftEmpty(readDraft(typed, { ...detail, screens: [] }))).toBe(true);
  });
});
