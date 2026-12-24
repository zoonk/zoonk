import "server-only";
import { type Filter, sql } from "@zoonk/db";

/**
 * A mock the learner handed in, settled or not. What they took, scored or were measured by counts
 * from the hand-in; only what the settlement records (mistakes, plan changes) waits for `finished`.
 */
export const HANDED_IN: Filter<"MockExam"> = (mock) => mock.status.in(["handedIn", "finished"]);

export const handedInSql = sql`status IN ('handedIn', 'finished')`;

export function isHandedIn<T extends { status: string }>(
  mock: T | null,
): mock is T & { status: "finished" | "handedIn" } {
  return mock?.status === "handedIn" || mock?.status === "finished";
}
