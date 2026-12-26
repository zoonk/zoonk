import "server-only";
import {
  type TeamsOwnAnswer,
  type TeamsOwnPart,
  type TransactionClient,
  asc,
  sql,
} from "@zoonk/db";
import { type LessonPlace, lessonPlaceSchema } from "../../../lesson-player/lesson-place-contract";
import { type OwnDb } from "../../access/own-db";

const LONGEST_GAP_SECONDS = 180;

const MS_PER_SECOND = 1000;

export type HeldPart = { answers: TeamsOwnAnswer[]; part: TeamsOwnPart };

/**
 * Held until the write ends, so two devices, a double tap and an answer that arrives with Finish take turns.
 */
export async function holdPart(
  tx: TransactionClient,
  { db, partId }: { db: OwnDb; partId: string },
): Promise<HeldPart | null> {
  await tx.execute(sql`SELECT 1 FROM teams_own_parts WHERE id = ${partId}::uuid FOR UPDATE`);
  const part = await db.query.teamsOwnParts.findFirst({ where: { id: partId } });
  return part ? { answers: await readAnswers(db, part), part } : null;
}

export function readRound(
  db: OwnDb,
  { partId, round }: { partId: string; round: number },
): Promise<TeamsOwnAnswer[]> {
  return db.query.teamsOwnAnswers.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { isReturn: false, partId, try: round },
  });
}

export function getRound(part: Pick<TeamsOwnPart, "tries"> | null): number {
  return (part?.tries ?? 0) + 1;
}

export function readAnswers(db: OwnDb, part: TeamsOwnPart): Promise<TeamsOwnAnswer[]> {
  return readRound(db, { partId: part.id, round: getRound(part) });
}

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
