import { describe, expect, it } from "vitest";
import { type GenerationFirstLesson } from "../../generation/generation-run";
import { getSetupWait } from "./setup-wait";

const BUILDING = { readingNotice: false, ready: false };
const READING = { readingNotice: true, ready: true };
const READY = { readingNotice: false, ready: true };
const STOP = { failure: "generation" as const };
const LIMIT = { status: "limitReached" as const, tier: "guest" as const };

function lessonThat(status: GenerationFirstLesson["status"]): GenerationFirstLesson {
  return { id: "lesson", minutes: 4, status, title: "Dawn" };
}

function waitFor(setup: Partial<Parameters<typeof getSetupWait>[0]>) {
  return getSetupWait({ firstLesson: null, plan: BUILDING, stop: null, ...setup });
}

describe(getSetupWait, () => {
  it("waits for lesson 1 first, saying what its build is on", () => {
    expect(waitFor({})).toStrictEqual({ kind: "lesson", phase: "preparing" });

    expect(waitFor({ plan: { ...BUILDING, readingNotice: true } })).toStrictEqual({
      kind: "lesson",
      phase: "notice",
    });

    expect(waitFor({ firstLesson: lessonThat("writing") })).toStrictEqual({
      kind: "lesson",
      phase: "writing",
    });
  });

  it("never waits for a lesson 1 that a limit holds, whatever its build is on", () => {
    const firstLesson = lessonThat("writing");

    for (const plan of [BUILDING, READING, READY]) {
      expect(waitFor({ firstLesson, limit: LIMIT, plan, stop: STOP })).toStrictEqual({
        kind: "held",
        lesson: firstLesson,
        limit: LIMIT,
      });
    }

    expect(waitFor({ limit: LIMIT }).kind).toBe("held");
    expect(waitFor({ limit: LIMIT, plan: READY, planRevealed: true }).kind).toBe("planReady");
  });

  it("offers a ready lesson 1 even when the rest of the build stopped or went on to finish", () => {
    const firstLesson = lessonThat("ready");

    expect(waitFor({ firstLesson, stop: STOP })).toStrictEqual({
      kind: "lessonReady",
      lesson: firstLesson,
    });

    expect(waitFor({ firstLesson, plan: READY, planRevealed: false }).kind).toBe("lessonReady");
  });

  it("offers the plan to a learner who tailored it, and to one who finished lesson 1", () => {
    expect(
      waitFor({ firstLesson: lessonThat("ready"), plan: READY, planRevealed: true }).kind,
    ).toBe("planReady");

    expect(waitFor({ firstLesson: lessonThat("done"), plan: READY }).kind).toBe("planReady");
  });

  it("waits for the plan, and then its notice, once lesson 1 is over", () => {
    const firstLesson = lessonThat("done");

    expect(waitFor({ firstLesson })).toStrictEqual({ kind: "plan", phase: "building" });

    expect(waitFor({ firstLesson, plan: READING })).toStrictEqual({
      kind: "plan",
      phase: "notice",
    });
  });

  it("says lesson 1's reads stopped while it's still being written, though the plan is done", () => {
    const connection = { failure: "connection" as const };
    const firstLesson = lessonThat("writing");

    expect(waitFor({ firstLesson, plan: READY, stop: connection })).toStrictEqual({
      ...connection,
      kind: "stopped",
    });

    expect(waitFor({ firstLesson: lessonThat("ready"), plan: READY, stop: connection }).kind).toBe(
      "lessonReady",
    );
  });

  it("offers the plan when its lesson 1 couldn't be written, and says a build stopped until then", () => {
    const firstLesson = lessonThat("stopped");

    expect(waitFor({ firstLesson, stop: STOP })).toStrictEqual({ ...STOP, kind: "stopped" });
    expect(waitFor({ firstLesson }).kind).toBe("plan");
    expect(waitFor({ firstLesson, plan: READY, stop: STOP }).kind).toBe("planReady");
  });
});
