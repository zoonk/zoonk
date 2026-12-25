import "server-only";
import { db } from "@zoonk/db";
import { findHold } from "../brands/billing/holds";
import { findOwnHold } from "./_utils/admit-cover";

/** What a company set aside to draw a chapter's map: the one whoever asked works for, else the course's own. */
export async function findMapHold({
  chapterId,
  userId,
}: {
  chapterId: string;
  userId?: string;
}): Promise<string | null> {
  const own = userId
    ? await findOwnHold(db, { kind: "mindMap", targetId: chapterId, userId })
    : null;

  const hold = own ?? (await findHold({ id: chapterId, work: "map" }));
  return hold?.id ?? null;
}
