import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { placeHolds, settleHoldInWrite } from "../../brands/billing/holds";
import { type HeldLesson, type WritingPayer } from "../jobs";
import { USE_HOLDS } from "../money/_utils/teams-plan";
import { type CompanyHold, holdForCompany } from "../money/hold-for-company";
import { openSetAside } from "./write-anew";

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

type Asked = {
  now: Date;
  payer: WritingPayer;
  requestId: string;
  /** Lessons of a course somebody is in, which a full limit doesn't stop. */
  started?: boolean;
};

/** One at a time, since each reads what the one before it left of the limit. */
async function holdInOrder(
  tx: TransactionClient,
  {
    lessonIds,
    now,
    organizationId,
    requestId,
    started,
  }: Pick<Asked, "now" | "requestId" | "started"> & {
    lessonIds: readonly string[];
    organizationId: string;
  },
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
    started,
    what: "newLesson",
  });

  return hold.status === "held"
    ? [
        { hold, lessonId },
        ...(await holdInOrder(tx, { lessonIds: rest, now, organizationId, requestId, started })),
      ]
    : [{ hold, lessonId }];
}

/**
 * All or none. A hold is keyed by the request, never by the lesson, so one that failed doesn't stop the next
 * company from paying for the same lesson of ours.
 */
export async function holdLessons(
  tx: TransactionClient,
  { lessonIds, now, payer, requestId, started }: Asked & { lessonIds: readonly string[] },
): Promise<NotHeld | { lessons: HeldLesson[]; status: "held" }> {
  const { organizationId } = payer;

  if (payer.kind !== "company") {
    await openSetAside(tx, { lessonIds, organizationId });
    return { lessons: lessonIds.map((lessonId) => ({ holdId: null, lessonId })), status: "held" };
  }

  const asked = await holdInOrder(tx, { lessonIds, now, organizationId, requestId, started });

  const lessons = asked.flatMap(({ hold, lessonId }) =>
    hold.status === "held" ? [{ holdId: hold.holdId, lessonId }] : [],
  );

  if (lessons.length === lessonIds.length) {
    await openSetAside(tx, { lessonIds, organizationId });
    return { lessons, status: "held" };
  }

  for (const { holdId } of lessons) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    await settleHoldInWrite(tx, holdId);
  }

  const stop = asked.at(-1)?.hold.status ?? "full";
  return NOT_HELD[stop === "held" ? "full" : stop];
}

/** `lessons` is how many it goes on to write, so a bill with no room for them says so at the press. */
export async function holdCourse(
  tx: TransactionClient,
  { lessons = 0, now, payer, requestId }: Asked & { lessons?: number },
): Promise<NotHeld | { holdId: string | null; status: "held" }> {
  if (payer.kind !== "company") {
    return { holdId: null, status: "held" };
  }

  const price = readAiPrice();

  if (price === null) {
    return { status: "noPlan" };
  }

  const micros = Math.ceil(COURSE_COST_MICROS * price);

  const placed = await placeHolds(tx, {
    asks: [{ id: requestId, micros, work: "outline" }],
    now,
    organizationId: payer.organizationId,
    roomMicros: micros + lessons * USE_HOLDS.newLesson,
  });

  if (placed.status === "held") {
    return { holdId: placed.ids[0] ?? null, status: "held" };
  }

  return NOT_HELD[placed.status];
}
