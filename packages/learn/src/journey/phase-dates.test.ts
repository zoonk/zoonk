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

  it("gives a finished phase no date", () => {
    const done = phase(0, { endDate: "2026-11-01", state: "done" });

    expect(getPhaseEnd({ phase: done, plan: plan([done]) })).toBeNull();
  });

  it("marks a learning phase ahead as an estimate, said by its month", () => {
    const ahead = phase(1, { endDate: "2026-12-01" });
    const end = getPhaseEnd({ phase: ahead, plan: plan([phase(0), ahead]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-12-01", precision: "month" });
  });

  it("says a far estimate by its month, in the next calendar year too", () => {
    const ahead = phase(1, { endDate: "2027-03-10" });
    const end = getPhaseEnd({ phase: ahead, plan: plan([phase(0), ahead]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2027-03-10", precision: "month" });
  });

  it("ends a phase on its challenge's day when that comes after its last lesson", () => {
    const current = phase(0, { checkpoint: CHALLENGE, endDate: "2026-11-20", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-11-22", precision: "day" });
  });

  it("ends any phase on its challenge's day as an estimate, as the challenge's own row says it", () => {
    const current = phase(0, {
      checkpoint: CHALLENGE,
      endDate: "2026-11-20",
      kind: "foundations",
      state: "current",
    });

    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-11-22", precision: "day" });
  });

  it("estimates a phase ahead whose challenge falls on its last day, as the challenge's row does", () => {
    const current = phase(0, { endDate: "2026-11-20", kind: "foundations", state: "current" });

    const ahead = phase(1, {
      checkpoint: { ...CHALLENGE, date: "2027-07-16" },
      endDate: "2027-07-16",
      kind: "gaps",
      startDate: "2026-11-21",
    });

    const shaped = plan([current, ahead]);
    const end = getPhaseEnd({ phase: ahead, plan: shaped });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2027-07-16", precision: "month" });

    expect(end && "isoDate" in end && getPhaseStart({ end, phase: ahead })).toStrictEqual({
      estimate: true,
      isoDate: "2026-11-21",
      precision: "month",
    });
  });

  it("estimates every phase's end when the goal's own date is an estimate", () => {
    const current = phase(0, { endDate: "2026-11-20", kind: "foundations", state: "current" });
    const last = phase(1, { endDate: "2027-11-13", kind: "finalStretch" });
    const shaped = plan([current, last], { schedule: EXAM_DAY });

    expect(getPhaseEnd({ phase: current, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2026-11-20",
      precision: "day",
    });

    expect(getPhaseEnd({ phase: last, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2027-11-13",
      precision: "month",
    });
  });

  it("ends the last phase without a day of its own with the plan", () => {
    const last = phase(0, { state: "current" });
    const shaped = plan([last], { estimate: { endDate: "2026-12-12" } });
    const end = getPhaseEnd({ phase: last, plan: shaped });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-12-12", precision: "month" });
  });

  it("says a phase ahead by its month however near it ends", () => {
    const near = phase(1, { endDate: "2026-11-27" });

    expect(getPhaseEnd({ phase: near, plan: plan([phase(0), near]) })).toMatchObject({
      precision: "month",
    });
  });

  it("gives a phase the learner didn't finish, or one left out, no date", () => {
    const unfinished = phase(0, { endDate: "2026-11-10", state: "unfinished" });
    const leftOut = phase(1, { endDate: "2026-11-20", state: "leftOut" });
    const shaped = plan([unfinished, leftOut]);

    expect(getPhaseEnd({ phase: unfinished, plan: shaped })).toBeNull();
    expect(getPhaseEnd({ phase: leftOut, plan: shaped })).toBeNull();
  });

  it("gives a learning phase under way its own day while no challenge is ahead", () => {
    const current = phase(0, { endDate: "2026-11-20", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: false, isoDate: "2026-11-20", precision: "day" });
  });

  it("says the estimated end of the phase under way by its day, however far", () => {
    const checkpoint = { ...CHALLENGE, date: "2027-03-01" };
    const current = phase(0, { checkpoint, endDate: "2027-02-20", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2027-03-01", precision: "day" });
  });

  it("keeps the day of a far end of the phase under way that isn't an estimate", () => {
    const current = phase(0, { endDate: "2027-08-14", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toStrictEqual({ estimate: false, isoDate: "2027-08-14", precision: "day" });
  });

  it("keeps a challenge on its phase's last day at that day", () => {
    const checkpoint = { ...CHALLENGE, date: "2026-11-20" };
    const current = phase(0, { checkpoint, endDate: "2026-11-20", state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toMatchObject({ isoDate: "2026-11-20" });
  });

  it("estimates the end of a phase after the exam, like a learning phase", () => {
    const after = phase(1, { endDate: "2026-12-01", kind: "afterExam" });
    const end = getPhaseEnd({ phase: after, plan: plan([phase(0), after]) });

    expect(end).toStrictEqual({ estimate: true, isoDate: "2026-12-01", precision: "month" });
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

  it("names a phase by its day when the plan isn't a short one", () => {
    const current = phase(0, { endDate: "2026-11-17", short: shortDays(1, 3), state: "current" });
    const end = getPhaseEnd({ phase: current, plan: plan([current]) });

    expect(end).toMatchObject({ isoDate: "2026-11-17" });
  });

  it("says an estimate core dates only by its year by that year, under way too", () => {
    const current = phase(0, {
      checkpoint: { ...CHALLENGE, state: "upcoming" },
      endDate: "2031-03-10",
      precision: "year",
      state: "current",
    });

    const ahead = phase(1, { endDate: "2032-06-01", precision: "year" });
    const shaped = plan([current, ahead]);

    expect(getPhaseEnd({ phase: current, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2031-03-10",
      precision: "year",
    });

    expect(getPhaseEnd({ phase: ahead, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2032-06-01",
      precision: "year",
    });
  });

  it("says a phase whose work has no place yet ends later", () => {
    const later = phase(1, { later: true });
    const end = getPhaseEnd({ phase: later, plan: plan([phase(0), later]) });

    expect(end).toStrictEqual({ later: true });
  });

  it("dates a last phase that ends with the plan by the forecast's year when that's all it knows", () => {
    const last = phase(1);

    const shaped = plan([phase(0), last], {
      estimate: { endDate: "2031-05-01", precision: "year" },
    });

    expect(getPhaseEnd({ phase: last, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2031-05-01",
      precision: "year",
    });
  });

  it("gives a phase still being planned no date", () => {
    const building = phase(0);

    expect(getPhaseEnd({ phase: building, plan: plan([building, phase(1)]) })).toBeNull();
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

  it("dates a challenge ahead by its month, or by its year when core dates its phase so", () => {
    const current = phase(0, { endDate: "2026-11-20", state: "current" });

    const far = phase(1, {
      checkpoint: { ...CHALLENGE, date: "2027-04-02" },
      endDate: "2027-04-02",
    });

    const byYear = phase(2, {
      checkpoint: { ...CHALLENGE, date: "2031-04-02" },
      endDate: "2031-04-02",
      precision: "year",
    });

    const shaped = plan([current, far, byYear]);

    expect(getChallengeDate({ phase: far, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2027-04-02",
      precision: "month",
    });

    expect(getChallengeDate({ phase: byYear, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2031-04-02",
      precision: "year",
    });
  });

  it("dates a challenge on an undated plan's finish as the finish is said", () => {
    const last = phase(1, {
      checkpoint: { ...CHALLENGE, date: "2027-01-10" },
      endDate: "2027-01-10",
    });

    const shaped = plan([phase(0, { state: "current" }), last], {
      estimate: { endDate: "2027-01-10", precision: "year" },
    });

    expect(getChallengeDate({ phase: last, plan: shaped })).toStrictEqual({
      estimate: true,
      isoDate: "2027-01-10",
      precision: "year",
    });
  });

  it("gives a challenge with no day yet no date", () => {
    const current = phase(0, { checkpoint: { ...CHALLENGE, date: null }, state: "current" });

    expect(getChallengeDate({ phase: current, plan: plan([current]) })).toBeNull();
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

  it("is none for a phase with no start yet", () => {
    expect(
      getPhaseStart({
        end: { estimate: true, isoDate: "2026-12-01", precision: "day" },
        phase: phase(1),
      }),
    ).toBeNull();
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

  it("leaves a finished plan without a known completion day undated", () => {
    const shaped = plan([phase(0, { state: "done" })], {
      end: { finishedOn: null, kind: "finished" },
      estimate: { endDate: "2027-07-01" },
    });

    expect(getPlanFinish({ goalKind: "learn", plan: shaped })).toBeNull();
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

  it("is the forecast's year when it's far", () => {
    const shaped = plan([phase(0)], { estimate: { endDate: "2031-05-01", precision: "year" } });
    const finish = getPlanFinish({ goalKind: "learn", plan: shaped });

    expect(finish).toStrictEqual({ estimate: true, isoDate: "2031-05-01", precision: "year" });
  });

  it("uses the saved finish precision for the finish row and the phase ending on that date", () => {
    const endDate = "2026-12-12";
    const last = phase(0, { endDate, precision: "month" });
    const shaped = plan([last], { estimate: { endDate, precision: "month" } });
    const expected = { estimate: true, isoDate: endDate, precision: "month" };

    expect(getPlanFinish({ goalKind: "learn", plan: shaped })).toStrictEqual(expected);
    expect(getPhaseEnd({ phase: last, plan: shaped })).toStrictEqual(expected);
  });

  it("is none for a plan with no date and no end yet", () => {
    expect(getPlanFinish({ goalKind: "learn", plan: plan([phase(0)]) })).toBeNull();
  });

  it("is none for an exam without a date", () => {
    const shaped = plan([phase(0)], { estimate: { endDate: "2026-12-12" } });

    expect(getPlanFinish({ goalKind: "exam", plan: shaped })).toBeNull();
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

  it("isn't for an exam, a paused goal, a finished plan or one with a date", () => {
    const shaped = plan([phase(0)], { estimate: beyond });

    expect(isPlanFinishLater({ goalKind: "exam", plan: shaped })).toBe(false);
    expect(isPlanFinishLater({ goalKind: "learn", paused: true, plan: shaped })).toBe(false);

    expect(
      isPlanFinishLater({
        goalKind: "learn",
        plan: { ...shaped, end: { finishedOn: "2026-12-05", kind: "finished" } },
      }),
    ).toBe(false);

    expect(
      isPlanFinishLater({
        goalKind: "learn",
        plan: { ...shaped, schedule: { ...shaped.schedule, targetDate: "2027-08-01" } },
      }),
    ).toBe(false);
  });
});
