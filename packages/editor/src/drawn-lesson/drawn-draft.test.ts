import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { describe, expect, it } from "vitest";
import {
  type DrawnDraft,
  NO_DRAFT,
  findProblems,
  isDraftEmpty,
  sayLine,
  sayOnPicture,
  toggleDropped,
} from "./drawn-draft";
import { moveDraft, toDraftLesson } from "./move-draft";

const text = { at: "cases.0.text", role: "text" as const, text: "Money goes back up to day 30." };

const detail = {
  drawing: { shapes: [{ kind: "text", text: "day 30" }] },
  map: [],
  needs: [],
  screens: [{ lines: [text] }],
  version: 1,
} as unknown as DrawnDetail;

const findAt = (said: string) => findProblems(sayLine(NO_DRAFT, text, said), detail).get(text.at);

type Try = { ask?: string; name: string };

/** Every customer is answered the same ways, so only who they are and their days tell them apart. */
function toLesson(tries: readonly Try[], version: number): DrawnDetail {
  const screens = tries.map(({ ask = "What do you offer?", name }, index) => {
    const at = `practice.${index}`;

    return {
      drop: at,
      lines: [
        { at: `${at}.text`, role: "text" as const, text: `${name} writes to you.` },
        { at: `${at}.ask`, role: "question" as const, text: ask },
        { at: `${at}.works.word`, role: "right" as const, text: "Store credit" },
        { at: `${at}.works.line`, role: "why" as const, text: `${name} is past day 30.` },
        { at: `${at}.misses.0.word`, role: "miss" as const, text: "Money back" },
      ],
    };
  });

  const needs = [{ least: 1, of: Object.fromEntries(screens.map(({ drop }) => [drop, 1])) }];
  return { ...detail, needs, screens, version };
}

const EVERYBODY = ["Nia", "Omar", "Ana", "Sam"].map((name) => ({ name }));
const before = toLesson(EVERYBODY, 1);

function findLine({ screens }: DrawnDetail, at: string) {
  const line = screens.flatMap(({ lines }) => lines).find((one) => one.at === at);

  if (!line) {
    throw new Error(`No line at ${at}`);
  }

  return line;
}

/** As it's kept on the device while the lesson is the one in `before`. */
const keep = (draft: DrawnDraft): DrawnDraft => ({ ...draft, from: toDraftLesson(before) });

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
});

describe("a draft of a lesson somebody else published a change to", () => {
  it("never takes out the exercise that moved to the place of the one it took out", () => {
    const draft = keep(toggleDropped(NO_DRAFT, "practice.0"));

    expect(moveDraft(draft, before)).toStrictEqual({ draft, lost: 0 });

    const withoutNia = moveDraft(draft, toLesson(EVERYBODY.slice(1), 2));

    expect(withoutNia.draft.dropped).toStrictEqual([]);
    expect(withoutNia.lost).toBe(1);
  });

  it("follows the screens and the lines it changed to where they are now", () => {
    const typed = sayLine(NO_DRAFT, findLine(before, "practice.2.text"), "Ana is waiting.");
    const draft = keep(toggleDropped(typed, "practice.1"));
    const now = toLesson([{ name: "Omar" }, { ask: "What does she get?", name: "Ana" }], 2);
    const moved = moveDraft(draft, now);

    expect(moved).toMatchObject({
      draft: { dropped: ["practice.0"], from: { version: 2 } },
      lost: 0,
    });

    expect(moved.draft.said).toStrictEqual({
      "practice.1.text": { text: "Ana is waiting.", was: "Ana writes to you." },
    });
  });

  it("keeps the last exercise there is", () => {
    const draft = keep(toggleDropped(toggleDropped(NO_DRAFT, "practice.0"), "practice.1"));
    const moved = moveDraft(draft, toLesson(EVERYBODY.slice(0, 2), 2));

    expect(moved).toMatchObject({ draft: { dropped: ["practice.0"] }, lost: 1 });
  });

  it("keeps what was typed over a line somebody else worded otherwise, and says what it was", () => {
    const typed = sayLine(NO_DRAFT, findLine(before, "practice.0.ask"), "My words");
    const now = toLesson([{ ask: "Their words", name: "Nia" }, ...EVERYBODY.slice(1)], 2);

    expect(moveDraft(keep(typed), now)).toMatchObject({
      draft: { said: { "practice.0.ask": { text: "My words", was: "What do you offer?" } } },
      lost: 0,
    });
  });

  it("says how much of it is gone with what it was about", () => {
    const typed = sayLine(NO_DRAFT, findLine(before, "practice.3.text"), "Sam is waiting.");
    const draft = keep(sayOnPicture(typed, "day 30", "day thirty"));

    const now = {
      ...toLesson(EVERYBODY.slice(0, 3), 2),
      drawing: { ...before.drawing, shapes: [] },
    };

    const moved = moveDraft(draft, now);

    expect(isDraftEmpty(moved.draft)).toBe(true);
    expect(moved.lost).toBe(2);
  });
});
