import "server-only";
import { db } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { deleteAskedRecording, failDraftAsk } from "./draft-work";

/** A run takes minutes, so one still reading after this never ended. */
const READING_DAYS = 1;
/** As long as the pictures of a lesson someone started are kept. */
const CUTTING_DAYS = 30;

const daysAgo = (days: number) => new Date(Date.now() - days * MS_PER_DAY);

/** Ends the asks nobody will finish, and deletes the recordings a run left behind. */
export async function tidyDraftAsks(): Promise<number> {
  const [stopped, left] = await Promise.all([
    db.query.brandDraftAsks.findMany({
      columns: { id: true },
      where: {
        OR: [
          { state: "reading", updatedAt: { lt: daysAgo(READING_DAYS) } },
          { state: "cutting", updatedAt: { lt: daysAgo(CUTTING_DAYS) } },
        ],
      },
    }),
    db.query.brandDraftAsks.findMany({
      columns: { id: true },
      where: { recordingUrl: { isNotNull: true }, updatedAt: { lt: daysAgo(READING_DAYS) } },
    }),
  ]);

  await Promise.all([
    ...stopped.map(({ id }) => failDraftAsk({ askId: id, problem: "broke" })),
    ...left.map(({ id }) => deleteAskedRecording(id)),
  ]);

  return stopped.length;
}
