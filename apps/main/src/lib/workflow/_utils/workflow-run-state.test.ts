import { type StepStreamMessage } from "@zoonk/core/workflows/steps";
import { type GenerationKind } from "@zoonk/learn/generation/generation-kinds";
import { describe, expect, it } from "vitest";
import {
  INITIAL_WORKFLOW_RUN_STATE,
  type WorkflowRunAction,
  type WorkflowRunState,
  getFollowedRunId,
  getReplacedRunIds,
  getRunStatus,
  workflowRunReducer,
} from "./workflow-run-state";

const MAX_LOST_CONNECTIONS = 5;

function run(actions: WorkflowRunAction[], from: WorkflowRunState = INITIAL_WORKFLOW_RUN_STATE) {
  return actions.reduce((state, action) => workflowRunReducer(state, action), from);
}

function event(message: StepStreamMessage, kind: GenerationKind = "curriculum"): WorkflowRunAction {
  return { kind, message, type: "event" };
}

function lostConnections(count: number): WorkflowRunAction[] {
  return Array.from({ length: count }, () => ({ type: "connectionLost" }) as const);
}

describe(workflowRunReducer, () => {
  it("keeps each step's furthest state as the run reports it", () => {
    const state = run([
      event({ status: "started", step: "understandGoal" }),
      event({ status: "completed", step: "understandGoal" }),
      event({ status: "started", step: "understandGoal" }),
      event({ status: "started", step: "saveSkills" }),
    ]);

    expect(state.steps).toStrictEqual({ saveSkills: "started", understandGoal: "completed" });
    expect(state.ready).toBe(false);
  });

  it("keeps when each step first reported each state, and the server's clock as the stream opened", () => {
    const state = run([
      { offsetMs: 1500, type: "serverClock" },
      event({ at: 1000, status: "started", step: "understandGoal" }),
      event({ at: 8000, status: "completed", step: "understandGoal" }),
      event({ at: 9000, status: "started", step: "understandGoal" }),
      event({ status: "started", step: "saveSkills" }),
    ]);

    expect(state.stepTimes).toStrictEqual({ understandGoal: { completed: 8000, started: 1000 } });
    expect(state.clockOffsetMs).toBe(1500);
  });

  it("keeps the newest skill the run's graph wrote, until the run starts again", () => {
    const named = run([
      event({ status: "started", step: "buildSkillGraph" }),
      event({ skillName: "Variables", status: "started", step: "buildSkillGraph" }),
      event({ skillName: "Loops", status: "started", step: "buildSkillGraph" }),
      event({ status: "completed", step: "buildSkillGraph" }),
    ]);

    expect(named.skillName).toBe("Loops");
    expect(named.steps).toStrictEqual({ buildSkillGraph: "completed" });

    expect(run([{ runIds: [], type: "restart" }], named).skillName).toBeNull();
  });

  it("keeps the warm-up deck the run reported, through a start over, without ending the wait", () => {
    const dealt = run([event({ status: "completed", step: "warmUpReady", warmUpId: "deck" })]);

    expect(dealt.warmUpId).toBe("deck");
    expect(dealt.ready).toBe(false);
    expect(run([{ runIds: [], type: "restart" }], dealt).warmUpId).toBe("deck");
  });

  it("keeps the word that the goal's deck won't come through a start over, so no skeleton comes back", () => {
    const failed = run([
      event({ status: "completed", step: "warmUpFailed" }),
      event({ status: "started", step: "buildSkillGraph" }),
      event({ status: "error", step: "buildSkillGraph" }),
    ]);

    expect(run([{ runIds: ["failed-run"], type: "restart" }], failed).steps).toStrictEqual({
      warmUpFailed: "completed",
    });
  });

  it("keeps the first lesson the run writes, ready once it reports so, through a replay", () => {
    const writing = event({
      lessonId: "lesson",
      lessonTitle: "Why birds sing at dawn",
      status: "started",
      step: "writeFirstLesson",
    });

    const ready = event({ lessonId: "lesson", status: "completed", step: "firstLessonReady" });
    const lesson = { id: "lesson", title: "Why birds sing at dawn" };

    expect(run([writing]).firstLesson).toStrictEqual({ ...lesson, status: "writing" });
    expect(run([writing, ready]).firstLesson).toStrictEqual({ ...lesson, status: "ready" });

    expect(run([writing, ready, writing]).firstLesson).toStrictEqual({
      ...lesson,
      status: "ready",
    });

    expect(run([writing, ready]).ready).toBe(false);
  });

  it("is ready once the step that ends the kind's wait finished", () => {
    const started = run([event({ status: "started", step: "createPlan" })]);
    const finished = run([event({ status: "completed", step: "createPlan" })], started);

    expect(started.ready).toBe(false);
    expect(finished.ready).toBe(true);
  });

  it("is ready when the run reports a step past the wait", () => {
    expect(
      run([event({ status: "completed", step: "understandingReady" }, "understanding")]).ready,
    ).toBe(true);

    expect(run([event({ status: "started", step: "outlineCourses" })]).ready).toBe(true);
  });

  it("fails when the run reports an error", () => {
    expect(
      run([event({ reason: "aiGenerationFailed", status: "error", step: "workflowError" })])
        .failure,
    ).toBe("generation");
  });

  it("ignores what the run reports after the wait is over", () => {
    const state = run([
      event({ status: "completed", step: "createPlan" }),
      event({ status: "error", step: "workflowError" }),
    ]);

    expect(state.ready).toBe(true);
    expect(state.failure).toBeNull();
  });

  it("follows the run a joining run hands over to", () => {
    const state = run([
      event({ entityId: "run-doing-the-work", status: "started", step: "joinRunningGoal" }),
    ]);

    expect(getFollowedRunId({ generationId: "joining-run", state })).toBe("run-doing-the-work");
    expect(state.steps).toStrictEqual({});
  });

  it("keeps following the run it joined when the joining run's stream ends", () => {
    const joined = run([
      event({ entityId: "run-doing-the-work", status: "started", step: "joinRunningGoal" }),
    ]);

    const state = run([{ runId: "joining-run", status: "completed", type: "runStatus" }], joined);

    expect(state.ready).toBe(false);
    expect(getRunStatus({ runId: "run-doing-the-work", state })).toBe("following");
  });

  it("ignores how a run it started over from ended", () => {
    const restarted = run([{ runIds: ["failed-run"], type: "restart" }]);
    const state = run([{ runId: "failed-run", status: "failed", type: "runStatus" }], restarted);

    expect(state.failure).toBeNull();
  });

  it("reopens a stream the server closed while its run still works", () => {
    const closed = run([{ runId: "run", status: "running", type: "runStatus" }]);
    const reopened = run([{ type: "reconnect" }], closed);

    expect(closed.reconnectIn).not.toBeNull();
    expect(closed.failure).toBeNull();
    expect(reopened.reconnectIn).toBeNull();
    expect(reopened.connection).toBe(closed.connection + 1);
  });

  it("is ready when the stream closed on a finished run", () => {
    expect(run([{ runId: "run", status: "completed", type: "runStatus" }]).ready).toBe(true);
  });

  it("fails when the stream closed on a failed or cancelled run", () => {
    expect(run([{ runId: "run", status: "failed", type: "runStatus" }]).failure).toBe("generation");

    expect(run([{ runId: "run", status: "cancelled", type: "runStatus" }]).failure).toBe(
      "generation",
    );
  });

  it("stops following a run the API can't find, instead of reconnecting to it", () => {
    const missing = run([{ runId: "run", status: "missing", type: "runStatus" }]);

    expect(missing.failure).toBe("generation");
    expect(missing.ended).toBe(true);
    expect(missing.reconnectIn).toBeNull();
  });

  it("tries again when the API couldn't tell the run's state, however many times", () => {
    const unavailable = Array.from(
      { length: MAX_LOST_CONNECTIONS + 1 },
      () => ({ runId: "run", status: "unavailable", type: "runStatus" }) as const,
    );

    const state = run(unavailable);

    expect(state.failure).toBeNull();
    expect(state.lostConnections).toBe(0);
    expect(state.reconnectIn).not.toBeNull();
  });

  it("waits longer after each lost connection in a row", () => {
    const delays = [1, 2, 3].map((count) => run(lostConnections(count)).reconnectIn ?? 0);

    expect(delays[1]).toBeGreaterThan(delays[0] ?? 0);
    expect(delays[2]).toBeGreaterThan(delays[1] ?? 0);
  });

  it("tells the learner once the connection kept dropping", () => {
    const almost = run(lostConnections(MAX_LOST_CONNECTIONS));
    const lost = run(lostConnections(1), almost);

    expect(almost.failure).toBeNull();
    expect(lost.failure).toBe("connection");
    expect(lost.reconnectIn).toBeNull();
  });

  it("starts the count over when an event arrives between lost connections", () => {
    const state = run([
      ...lostConnections(MAX_LOST_CONNECTIONS),
      event({ status: "started", step: "understandGoal" }),
      ...lostConnections(MAX_LOST_CONNECTIONS),
    ]);

    expect(state.failure).toBeNull();
  });

  it("follows the same run again when the learner reconnects", () => {
    const lost = run([
      event({ status: "started", step: "understandGoal" }),
      ...lostConnections(MAX_LOST_CONNECTIONS + 1),
    ]);

    const resumed = run([{ type: "resume" }], lost);

    expect(resumed.failure).toBeNull();
    expect(resumed.lostConnections).toBe(0);
    expect(resumed.connection).toBe(lost.connection + 1);
    expect(resumed.steps).toStrictEqual({ understandGoal: "started" });
  });

  it("forgets a failed run once it's started again", () => {
    const failed = run([
      event({ status: "started", step: "saveSkills" }),
      event({ status: "error", step: "workflowError" }),
    ]);

    const restarted = run(
      [
        { runIds: ["failed-run"], type: "restart" },
        { runId: "failed-run", type: "polled" },
      ],
      failed,
    );

    expect(restarted.failure).toBeNull();
    expect(restarted.steps).toStrictEqual({});
    expect(getFollowedRunId({ generationId: "failed-run", state: restarted })).toBeNull();
    expect(getRunStatus({ runId: null, state: restarted })).toBe("waiting");

    const next = run([{ runId: "new-run", type: "polled" }], restarted);

    expect(getFollowedRunId({ generationId: "failed-run", state: next })).toBe("new-run");
  });

  it("fails when no run started", () => {
    expect(run([{ type: "notStarted" }]).failure).toBe("notStarted");
  });

  it("stays ready when the wait for a run ends after it was ready", () => {
    const state = run([
      { runId: "run", status: "completed", type: "runStatus" },
      { type: "notStarted" },
    ]);

    expect(getRunStatus({ runId: "run", state })).toBe("ready");
  });
});

describe(getRunStatus, () => {
  it("waits until the run is known, then follows it", () => {
    expect(getRunStatus({ runId: null, state: INITIAL_WORKFLOW_RUN_STATE })).toBe("waiting");
    expect(getRunStatus({ runId: "run", state: INITIAL_WORKFLOW_RUN_STATE })).toBe("following");
  });

  it("says the run failed whatever the reason", () => {
    expect(
      getRunStatus({ runId: "run", state: run(lostConnections(MAX_LOST_CONNECTIONS + 1)) }),
    ).toBe("failed");
  });

  it("keeps lesson events after the plan is ready until the lesson settles", () => {
    const state = run([
      event({
        lessonId: "lesson",
        lessonTitle: "Dawn",
        status: "started",
        step: "writeFirstLesson",
      }),
      event({ status: "completed", step: "goalReady" }),
      event({ lessonId: "lesson", status: "completed", step: "firstLessonReady" }),
    ]);

    expect(state.ready).toBe(true);
    expect(state.firstLesson?.status).toBe("ready");
  });

  it("marks a failed goal ended even after its plan became ready", () => {
    const state = run([
      event({
        lessonId: "lesson",
        lessonTitle: "Dawn",
        status: "started",
        step: "writeFirstLesson",
      }),
      event({ status: "completed", step: "goalReady" }),
      event({ status: "error", step: "workflowError" }),
    ]);

    expect(state.ready).toBe(true);
    expect(state.ended).toBe(true);
  });

  it.each([false, true])(
    "ends a closed ready-plan stream with lesson ready=%s while its run still works",
    (ready) => {
      const afterPlan = run([
        event({
          lessonId: "lesson",
          lessonTitle: "Dawn",
          status: "started",
          step: "writeFirstLesson",
        }),
        event({ status: "completed", step: "goalReady" }),
        ...(ready
          ? [event({ lessonId: "lesson", status: "completed", step: "firstLessonReady" })]
          : []),
      ]);

      const cycle: WorkflowRunAction[] = [
        { runId: "run", status: "running", type: "runStatus" },
        { type: "reconnect" },
      ];

      const afterReopens = run(Array.from({ length: 80 }, () => cycle).flat(), afterPlan);
      const closed = run([{ runId: "run", status: "running", type: "runStatus" }], afterReopens);

      expect({ ended: closed.ended, reconnectIn: closed.reconnectIn }).toStrictEqual({
        ended: true,
        reconnectIn: null,
      });
    },
  );
});

describe(getReplacedRunIds, () => {
  const failed = run([
    { runId: "old-run", type: "polled" },
    { runId: "old-run", status: "failed", type: "runStatus" },
  ]);

  it("starts over on a newly confirmed run, so the old run's failure doesn't hold it", () => {
    const replaced = getReplacedRunIds({ confirmed: "new-run", previous: null, state: failed });

    expect(replaced).toStrictEqual(["old-run"]);

    const next = run([{ runIds: replaced ?? [], type: "restart" }], failed);

    expect(getFollowedRunId({ generationId: "new-run", state: next })).toBe("new-run");
    expect(getRunStatus({ runId: "new-run", state: next })).toBe("following");
  });

  it("keeps following when the confirmed run is the one already followed", () => {
    const joined = run([{ runId: "run-doing-the-work", type: "polled" }]);

    expect(
      getReplacedRunIds({ confirmed: "run-doing-the-work", previous: null, state: joined }),
    ).toBeNull();
  });

  it("ignores a run it already replaced and a run that's no longer named", () => {
    const restarted = run([{ runIds: ["old-run"], type: "restart" }], failed);

    expect(
      getReplacedRunIds({ confirmed: "old-run", previous: null, state: restarted }),
    ).toBeNull();

    expect(getReplacedRunIds({ confirmed: null, previous: "old-run", state: failed })).toBeNull();
  });
});
