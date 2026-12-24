import "server-only";
import { type TeamsOwnAnswer, type TeamsOwnPart, type TransactionClient } from "@zoonk/db";
import { type LessonPlace, lessonPlaceSchema } from "../../../lesson-player/lesson-place-contract";
import { type OwnDb } from "../../access/own-db";

/** More between two signs of life was spent somewhere else. */
const LONGEST_GAP_SECONDS = 180;

const MS_PER_SECOND = 1000;

export type HeldPart = {
  /** Of this go at it, oldest first. */
  answers: TeamsOwnAnswer[];
  part: TeamsOwnPart;
};

/**
 * One person's part of something, held until the write ends, so two devices, a double tap and an answer that
 * arrives with Finish take turns.
 */
export async function holdPart(
  tx: TransactionClient,
  { db, partId }: { db: OwnDb; partId: string },
): Promise<HeldPart | null> {
  await tx.$queryRaw`SELECT 1 FROM teams_own_parts WHERE id = ${partId}::uuid FOR UPDATE`;
  const part = await db.teamsOwnPart.findFirst({ where: { id: partId } });
  return part && { answers: await readAnswers(db, part), part };
}

export function readRound(
  db: OwnDb,
  { partId, round }: { partId: string; round: number },
): Promise<TeamsOwnAnswer[]> {
  return db.teamsOwnAnswer.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { isReturn: false, partId, try: round },
  });
}

/** Which go at it they're in. A lesson has one, and a check another after each that wasn't enough. */
export function getRound(part: Pick<TeamsOwnPart, "tries"> | null): number {
  return (part?.tries ?? 0) + 1;
}

export function readAnswers(db: OwnDb, part: TeamsOwnPart): Promise<TeamsOwnAnswer[]> {
  return readRound(db, { partId: part.id, round: getRound(part) });
}

/** What the time and "seen now" become when this person gives a sign of life in the lesson, or leaves it. */
export function countTime(
  { lastSeenAt, seconds }: Pick<TeamsOwnPart, "lastSeenAt" | "seconds">,
  { isLeaving = false, now }: { isLeaving?: boolean; now: Date },
): Pick<TeamsOwnPart, "lastSeenAt" | "seconds"> {
  const passed = lastSeenAt
    ? Math.max(0, Math.floor((now.getTime() - lastSeenAt.getTime()) / MS_PER_SECOND))
    : 0;

  return {
    lastSeenAt: isLeaving ? null : now,
    seconds: seconds + Math.min(passed, LONGEST_GAP_SECONDS),
  };
}

export function readPlace(part: Pick<TeamsOwnPart, "place">): LessonPlace | undefined {
  return lessonPlaceSchema.safeParse(part.place).data;
}
