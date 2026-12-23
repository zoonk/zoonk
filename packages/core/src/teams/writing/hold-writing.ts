import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { LESSON_HOLD_MICROS } from "../../brands/billing/_utils/bill-amounts";
import { type HoldAsk, placeHolds } from "../../brands/billing/holds";
import { type HeldLesson, type WritingPayer } from "../jobs";

/** Naming a course's lessons and reading what its documents ask for, at what it costs us. */
const COURSE_COST_MICROS = 120_000;

export type NotHeld = { status: "limitFull" | "noPlan" };

async function hold(
  tx: TransactionClient,
  { asks, now, organizationId }: { asks: HoldAsk[]; now: Date; organizationId: string },
): Promise<NotHeld | { ids: string[]; status: "held" }> {
  const placed = await placeHolds(tx, { asks, now, organizationId });

  if (placed.status === "held") {
    return placed;
  }

  return { status: placed.status === "unpaid" ? "noPlan" : "limitFull" };
}

/**
 * Sets aside what lessons may cost whoever pays, all or none. A hold is keyed by the request, never by the
 * lesson, so one that failed doesn't stop the next company from paying for the same lesson of ours.
 */
export async function holdLessons(
  tx: TransactionClient,
  {
    lessonIds,
    now,
    payer,
    requestId,
  }: { lessonIds: readonly string[]; now: Date; payer: WritingPayer; requestId: string },
): Promise<NotHeld | { lessons: HeldLesson[]; status: "held" }> {
  if (payer.kind !== "company") {
    return { lessons: lessonIds.map((lessonId) => ({ holdId: null, lessonId })), status: "held" };
  }

  const held = await hold(tx, {
    asks: lessonIds.map((lessonId) => ({
      id: `${requestId}:${lessonId}`,
      micros: LESSON_HOLD_MICROS,
      work: "lesson",
    })),
    now,
    organizationId: payer.organizationId,
  });

  return held.status === "held"
    ? {
        lessons: lessonIds.map((lessonId, index) => ({
          holdId: held.ids[index] ?? null,
          lessonId,
        })),
        status: "held",
      }
    : held;
}

/** The same for naming a course's lessons, which nobody can count before they're named. */
export async function holdCourse(
  tx: TransactionClient,
  { now, payer, requestId }: { now: Date; payer: WritingPayer; requestId: string },
): Promise<NotHeld | { holdId: string | null; status: "held" }> {
  if (payer.kind !== "company") {
    return { holdId: null, status: "held" };
  }

  const price = readAiPrice();

  if (price === null) {
    return { status: "noPlan" };
  }

  const held = await hold(tx, {
    asks: [{ id: requestId, micros: Math.ceil(COURSE_COST_MICROS * price), work: "outline" }],
    now,
    organizationId: payer.organizationId,
  });

  return held.status === "held" ? { holdId: held.ids[0] ?? null, status: "held" } : held;
}
