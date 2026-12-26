import { type Assignment, type Work } from "@zoonk/db";
import { findLatestTry } from "../work/work-decision";
import { isTryOver } from "./test-clock";
import { type TestRules } from "./test-rules";

/** `open` is one they can start, go on with or, with a try left, take again. */
export type OwnTestState = "closed" | "done" | "early" | "open";

/**
 * What a student can do with a test now. Whatever offers it to them, opens it or shows its right answers asks
 * here. More time is theirs alone, so a try that's going on is open after it closed for the class.
 */
export function findOwnTestState({
  now,
  rules: { tries, way },
  test: { dueAt, opensAt },
  works,
}: {
  now: Date;
  rules: Pick<TestRules, "tries" | "way">;
  test: Pick<Assignment, "dueAt" | "opensAt">;
  works: readonly Pick<Work, "endsAt" | "place" | "startedAt" | "state" | "try">[];
}): OwnTestState {
  const latest = findLatestTry(works);

  if (latest && !isTryOver({ closesAt: dueAt, now, work: latest })) {
    return "open";
  }

  // Paper and cards are asked once.
  if (latest && latest.try >= (way === "screens" ? tries : 1)) {
    return "done";
  }

  if (opensAt && now < opensAt) {
    return "early";
  }

  if (dueAt && now > dueAt) {
    return latest ? "done" : "closed";
  }

  return "open";
}
