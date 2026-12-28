import { describe, expect, it } from "vitest";
import { findReadTry, isWorkDone } from "./work-decision";

const AGAIN = { again: true, byId: "teacher" };

describe(findReadTry, () => {
  it("reads what a student ended while they try it again by themselves, and the new one once it ends", () => {
    const done = { decision: null, state: "finished", try: 1 };
    const again = { decision: null, state: "started", try: 2 };

    expect(findReadTry([])).toBeNull();
    expect(findReadTry([again])).toBe(again);
    expect(findReadTry([done, again])).toBe(done);
    expect(findReadTry([{ ...done, decision: AGAIN }, again])).toBe(again);
    expect(findReadTry([done, { ...again, state: "finished" }])).toMatchObject({ try: 2 });
  });
});

describe(isWorkDone, () => {
  it("keeps work done while its student tries it again, unless their teacher asked for it", () => {
    const done = { decision: null, state: "finished", try: 1 };
    const redo = { decision: null, state: "started", try: 2 };

    expect(isWorkDone([redo])).toBe(false);
    expect(isWorkDone([done, redo])).toBe(true);
    expect(isWorkDone([{ ...done, decision: AGAIN }, redo])).toBe(false);

    expect(
      isWorkDone([
        { ...done, decision: AGAIN },
        { ...redo, state: "finished" },
      ]),
    ).toBe(true);
  });
});
