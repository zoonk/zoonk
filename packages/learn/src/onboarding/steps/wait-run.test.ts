import { describe, expect, it } from "vitest";
import { type PollStatus } from "../../_utils/use-poll";
import { WAITING_RUN, getFirstLesson, getNoticeStop, getUnreadLesson } from "./wait-run";

function restart() {
  return null;
}

function retry() {
  return null;
}

describe(getNoticeStop, () => {
  it.each<PollStatus>(["polling"])("keeps a healthy notice wait open while %s", (status) => {
    expect(getNoticeStop({ poll: { restart, status }, run: WAITING_RUN })).toBeNull();
  });

  it.each<PollStatus>(["timedOut"])("offers to reconnect when the poll is %s", (status) => {
    expect(getNoticeStop({ poll: { restart, status }, run: WAITING_RUN })).toStrictEqual({
      failure: "connection",
      retry: restart,
    });
  });

  it("offers to try again when the run stopped, but not when only its updates did", () => {
    const poll = { restart, status: "polling" as const };

    expect(
      getNoticeStop({ poll, run: { failure: "connection", status: "failed", steps: {} } }),
    ).toBeNull();

    expect(
      getNoticeStop({ poll, run: { failure: "generation", retry, status: "failed", steps: {} } }),
    ).toStrictEqual({ failure: "generation", retry });
  });
});

describe(getFirstLesson, () => {
  const writing = {
    id: "lesson",
    line: "A quiet hour carries a song further.",
    minutes: 4,
    picture: null,
    status: "writing" as const,
    title: "Why birds sing at dawn",
  };

  const ready = { ...writing, status: "ready" as const };

  it("offers only the lesson the goal opens with, whatever the run wrote before", () => {
    const other = { ...ready, id: "beginner" };

    expect(getFirstLesson({ read: null, run: WAITING_RUN })).toBeNull();
    expect(getFirstLesson({ read: writing, run: WAITING_RUN })).toStrictEqual(writing);
    expect(getFirstLesson({ read: null, run: { ...WAITING_RUN, firstLesson: ready } })).toBeNull();

    expect(getFirstLesson({ read: writing, run: { ...WAITING_RUN, firstLesson: other } })).toBe(
      writing,
    );
  });

  it("keeps a lesson ready that either side calls ready", () => {
    expect(getFirstLesson({ read: ready, run: { ...WAITING_RUN, firstLesson: writing } })).toBe(
      ready,
    );

    expect(getFirstLesson({ read: writing, run: { ...WAITING_RUN, firstLesson: ready } })).toBe(
      ready,
    );
  });

  it("keeps a lesson the learner finished done when the stream replays it as ready", () => {
    const done = { ...writing, status: "done" as const };

    expect(getFirstLesson({ read: done, run: { ...WAITING_RUN, firstLesson: ready } })).toBe(done);
  });

  it("keeps a stopped lesson stopped when the goal replays writing", () => {
    const read = { ...writing, status: "stopped" as const };

    expect(
      getFirstLesson({
        read,
        run: { ...WAITING_RUN, firstLesson: { ...read, status: "writing" } },
      }),
    ).toBe(read);
  });

  it("lets live readiness recover a stopped read", () => {
    expect(
      getFirstLesson({
        read: { ...writing, status: "stopped" },
        run: { ...WAITING_RUN, firstLesson: ready },
      }),
    ).toBe(ready);
  });

  it("resets a stopped read only when the followed run changes", () => {
    const read = { ...writing, status: "stopped" as const };
    const old = { ...WAITING_RUN, firstLesson: writing, id: "old" };

    expect(getFirstLesson({ read, readGenerationId: "old", run: old })?.status).toBe("stopped");

    expect(
      getFirstLesson({ read, readGenerationId: "old", run: { ...old, id: "new" } })?.status,
    ).toBe("writing");

    expect(
      getFirstLesson({ read, readGenerationId: "new", run: { ...old, id: "new" } })?.status,
    ).toBe("stopped");
  });
});

describe(getUnreadLesson, () => {
  const lesson = {
    id: "lesson",
    line: null,
    minutes: 4,
    picture: null,
    status: "ready" as const,
    title: "Dawn",
  };

  it("asks for a read when the run names a lesson the read doesn't, once per news about it", () => {
    const run = { ...WAITING_RUN, firstLesson: lesson };

    expect(getUnreadLesson({ read: null, run: WAITING_RUN })).toBeNull();
    expect(getUnreadLesson({ read: lesson, run })).toBeNull();
    expect(getUnreadLesson({ read: null, run })).toBe("lesson:ready");

    expect(getUnreadLesson({ read: { ...lesson, id: "beginner" }, run })).toBe("lesson:ready");
  });

  it("asks for a read when the run calls lesson 1 ready before the read does", () => {
    const run = { ...WAITING_RUN, firstLesson: lesson };

    expect(getUnreadLesson({ read: { ...lesson, status: "writing" }, run })).toBe("lesson:ready");
  });
});
