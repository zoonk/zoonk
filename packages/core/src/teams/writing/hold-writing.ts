import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { placeHolds, settleHoldInWrite } from "../../brands/billing/holds";
import { type HeldLesson, type WritingPayer } from "../jobs";
import { type CompanyHold, holdForCompany } from "../money/hold-for-company";

/** Naming a course's lessons and reading what its documents ask for, at what it costs us. */
const COURSE_COST_MICROS = 120_000;

/** `paused`: the company never paid a bill, and used what we let it use before that. */
export type NotHeld = { status: "limitFull" | "noPlan" | "paused" };

const NOT_HELD: Record<Exclude<CompanyHold["status"], "held">, NotHeld> = {
  full: { status: "limitFull" },
  off: { status: "limitFull" },
  paused: { status: "paused" },
  personFull: { status: "limitFull" },
  unpaid: { status: "noPlan" },
};

type Asked = { now: Date; payer: WritingPayer; requestId: string };

/** One at a time, since each reads what the one before it left of the limit. */
async function holdInOrder(
  tx: TransactionClient,
  {
    lessonIds,
    now,
    organizationId,
    requestId,
  }: Pick<Asked, "now" | "requestId"> & { lessonIds: readonly string[]; organizationId: string },
): Promise<{ hold: CompanyHold; lessonId: string }[]> {
  const [lessonId, ...rest] = lessonIds;

  if (!lessonId) {
    return [];
  }

  const hold = await holdForCompany(tx, {
    id: `${requestId}:${lessonId}`,
    lessonId,
    now,
    organizationId,
    what: "newLesson",
  });

  return hold.status === "held"
    ? [
        { hold, lessonId },
        ...(await holdInOrder(tx, { lessonIds: rest, now, organizationId, requestId })),
      ]
    : [{ hold, lessonId }];
}

/**
 * Sets aside what lessons may cost whoever pays, all or none. A hold is keyed by the request, never by the
 * lesson, so one that failed doesn't stop the next company from paying for the same lesson of ours.
 */
export async function holdLessons(
  tx: TransactionClient,
  { lessonIds, now, payer, requestId }: Asked & { lessonIds: readonly string[] },
): Promise<NotHeld | { lessons: HeldLesson[]; status: "held" }> {
  if (payer.kind !== "company") {
    return { lessons: lessonIds.map((lessonId) => ({ holdId: null, lessonId })), status: "held" };
  }

  const { organizationId } = payer;
  const asked = await holdInOrder(tx, { lessonIds, now, organizationId, requestId });

  const lessons = asked.flatMap(({ hold, lessonId }) =>
    hold.status === "held" ? [{ holdId: hold.holdId, lessonId }] : [],
  );

  if (lessons.length === lessonIds.length) {
    return { lessons, status: "held" };
  }

  for (const { holdId } of lessons) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    await settleHoldInWrite(tx, holdId);
  }

  const stop = asked.at(-1)?.hold.status ?? "full";
  return NOT_HELD[stop === "held" ? "full" : stop];
}

/** The same for naming a course's lessons, which nobody can count before they're named. */
export async function holdCourse(
  tx: TransactionClient,
  { now, payer, requestId }: Asked,
): Promise<NotHeld | { holdId: string | null; status: "held" }> {
  if (payer.kind !== "company") {
    return { holdId: null, status: "held" };
  }

  const price = readAiPrice();

  if (price === null) {
    return { status: "noPlan" };
  }

  const placed = await placeHolds(tx, {
    asks: [{ id: requestId, micros: Math.ceil(COURSE_COST_MICROS * price), work: "outline" }],
    now,
    organizationId: payer.organizationId,
  });

  if (placed.status === "held") {
    return { holdId: placed.ids[0] ?? null, status: "held" };
  }

  return NOT_HELD[placed.status];
}
