import { describe, expect, it } from "vitest";
import {
  getChallengeDate,
  getPhaseEnd,
  getPhaseStart,
  getPlanFinish,
  isPlanFinishLater,
} from "./phase-dates";

type Phase = Parameters<typeof getPhaseEnd>[0]["phase"];
type Plan = Parameters<typeof getPhaseEnd>[0]["plan"];

const TODAY = "2026-11-15";

const CHALLENGE = {
  date: "2026-11-22",
  locked: false,
  planItemId: null,
  state: "upcoming" as const,
  when: "date" as const,
};

const EXAM_DAY = {
  targetDate: "2027-11-14",
  targetDateEstimated: true,
  targetDateNamedMonth: false,
};

function phase(index: number, attrs: Partial<Phase> = {}): Phase {
  return {
    checkpoint: null,
    endDate: null,
    index,
    kind: "learn",
    short: null,
    startDate: null,
    state: "upcoming",
    ...attrs,
  };
}

function plan(phases: Phase[], attrs: Partial<Plan> = {}): Plan {
  return {
    end: null,
    estimate: { endDate: null },
    phases,
    schedule: { targetDate: null, targetDateEstimated: false, targetDateNamedMonth: false },
    shortPlan: null,
    week: { startDate: TODAY },
    ...attrs,
  };
}

function shortDays(firstDay: number, lastDay: number): NonNullable<Phase["short"]> {
  return { firstDay, focus: "practice", lastDay };
}

describe(getPhaseEnd, () => {
  it("names a phase by the day it ends, with no estimate once it's under way", () => {
    const current = phase(0, { endDate: "2026-11-20", kind: "foundations", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: false, isoDate: "2026-11-20", precision: "day" });
  });

  it("marks a learning phase ahead as an estimate, said by its month", () => {
    const ahead = phase(1, { endDate: "2026-12-01" });
    const end = getPhaseEnd({ phase: ahead, plan: plan([phase(0), ahead]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-12-01", precision: "month" });
  });

  it("ends a phase on its challenge's day when that comes after its last lesson", () => {
    const current = phase(0, { checkpoint: CHALLENGE, endDate: "2026-11-20", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-11-22", precision: "day" });
  });

  it("ends the last phase without a day of its own with the plan", () => {
    const last = phase(0, { state: "current" });
    const shaped = plan([last], { estimate: { endDate: "2026-12-12" } });
    const end = getPhaseEnd({ phase: last, plan: shaped });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-12-12", precision: "month" });
  });

  it("ends the last phase before the exam with the plan, whatever comes after the exam", () => {
    const last = phase(0, { state: "current" });
    const afterExam = phase(1, { kind: "afterExam" });
    const shaped = plan([last, afterExam], { estimate: { endDate: "2026-12-12" } });
    const end = getPhaseEnd({ phase: last, plan: shaped });

    expect(end).toMatchObject({ isoDate: "2026-12-12" });
  });

  it("names a short plan's phase by its days", () => {
    const short = shortDays(1, 3);
    const current = phase(0, { endDate: "2026-11-17", short, state: "current" });
    const shaped = plan([current], { shortPlan: { days: 5, mockDate: null } });

    expect(getPhaseEnd({ phase: current, plan: shaped })).toStrictEqual({ short });
  });

  it("leaves a phase at its last lesson once its challenge is behind the learner", () => {
    const checkpoint = { ...CHALLENGE, state: "done" as const };
    const current = phase(0, { checkpoint, endDate: "2026-11-20", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: false, isoDate: "2026-11-20", precision: "day" });
  });

  it("says a phase whose work has no place yet ends later", () => {
    const later = phase(1, { later: true });
    const end = getPhaseEnd({ phase: later, plan: plan([phase(0), later]) });

    expect(end).toStrictEqual({ later: true });
  });
});

describe(getChallengeDate, () => {
  it("says a challenge under a phase whose work has no place yet comes later", () => {
    const later = phase(1, { checkpoint: { ...CHALLENGE, date: null, later: true }, later: true });
    const end = getChallengeDate({ phase: later, plan: plan([phase(0), later]) });

    expect(end).toStrictEqual({ later: true });
  });

  it("dates a far challenge on the last day of the phase under way by its day, as the phase", () => {
    const current = phase(0, {
      checkpoint: { ...CHALLENGE, date: "2027-02-27", precision: "month" },
      endDate: "2027-02-27",
      precision: "month",
      state: "current",
    });

    const shaped = plan([current, phase(1)]);
    const phaseEnd = { estimate: true, isoDate: "2027-02-27", precision: "day" };

    expect(getPhaseEnd({ phase: current, plan: shaped })).toStrictEqual(phaseEnd);
    expect(getChallengeDate({ phase: current, plan: shaped })).toStrictEqual(phaseEnd);
  });
});

describe(getPhaseStart, () => {
  it("is an estimate for a phase ahead whose end is one, so a range marks both ends", () => {
    const ahead = phase(1, { endDate: "2027-01-16", startDate: "2026-12-13" });
    const end = getPhaseEnd({ phase: ahead, plan: plan([phase(0), ahead]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2027-01-16", precision: "month" });

    expect(
      getPhaseStart({
        end: { estimate: true, isoDate: "2027-01-16", precision: "month" },
        phase: ahead,
      }),
    ).toStrictEqual({ estimate: true, isoDate: "2026-12-13", precision: "month" });
  });

  it("is the day the learner began a phase under way, even while its end is an estimate", () => {
    const current = phase(0, {
      checkpoint: CHALLENGE,
      endDate: "2026-11-20",
      startDate: "2026-11-02",
      state: "current",
    });

    expect(
      getPhaseStart({
        end: { estimate: true, isoDate: "2026-11-22", precision: "day" },
        phase: current,
      }),
    ).toStrictEqual({ estimate: false, isoDate: "2026-11-02", precision: "day" });
  });
});

describe(getPlanFinish, () => {
  it("uses the actual completion day instead of the scheduled end of a finished plan", () => {
    const shaped = plan([phase(0, { state: "done" })], {
      end: { finishedOn: "2026-12-05", kind: "finished" },
      estimate: { endDate: "2027-07-01" },
      schedule: {
        targetDate: "2027-08-01",
        targetDateEstimated: false,
        targetDateNamedMonth: false,
      },
    });

    expect(getPlanFinish({ goalKind: "learn", plan: shaped })).toStrictEqual({
      estimate: false,
      isoDate: "2026-12-05",
      precision: "day",
    });
  });

  it("is the exam's date, an estimate when the date is", () => {
    const shaped = plan([phase(0)], { schedule: EXAM_DAY });
    const finish = getPlanFinish({ goalKind: "exam", plan: shaped });

    expect(finish).toStrictEqual({ estimate: true, isoDate: "2027-11-14", precision: "day" });
  });

  it("is the plan's own end, about, when the learner set no date", () => {
    const shaped = plan([phase(0)], { estimate: { endDate: "2026-12-12" } });
    const finish = getPlanFinish({ goalKind: "learn", plan: shaped });

    expect(finish).toStrictEqual({ estimate: true, isoDate: "2026-12-12", precision: "month" });
  });

  it("has no end from the learner's pace while the goal is paused", () => {
    const shaped = plan([phase(0)], { estimate: { endDate: "2026-12-12" } });

    expect(getPlanFinish({ goalKind: "learn", paused: true, plan: shaped })).toBeNull();
  });

  it("keeps the exam's likely date while the goal is paused", () => {
    const shaped = plan([phase(0)], { schedule: EXAM_DAY });
    const finish = getPlanFinish({ goalKind: "exam", paused: true, plan: shaped });

    expect(finish).toStrictEqual({ estimate: true, isoDate: "2027-11-14", precision: "day" });
  });
});

describe(isPlanFinishLater, () => {
  const beyond = { endDate: null, finishReason: "beyondHorizon" as const };

  it("is later for a plan with no date whose finish lies past the years it lays out", () => {
    const shaped = plan([phase(0)], { estimate: beyond });

    expect(isPlanFinishLater({ goalKind: "learn", plan: shaped })).toBe(true);
  });
});
