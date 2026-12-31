import "server-only";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";

async function findItsTraining(client: TransactionClient, courseId: string) {
  const course = await client.query.courses.findFirst({
    columns: { organizationId: true },
    where: { id: courseId },
  });

  const organizationId = course?.organizationId;

  const edition = organizationId
    ? await systemDb(client, organizationId).query.teamsEditions.findFirst({
        where: { courseId, training: { cardId: { isNull: true }, iconId: { isNull: true } } },
      })
    : undefined;

  return edition && organizationId ? { organizationId, trainingId: edition.trainingId } : null;
}

/** Null for any course that isn't one a company made for its people, or that has its picture. */
export async function findCourseWithoutPicture(courseId: string): Promise<string | null> {
  return (await findItsTraining(db, courseId)) ? courseId : null;
}

/** The writer's first pick, which never takes the place of one somebody chose meanwhile. */
export async function giveCoursePicture(
  tx: TransactionClient,
  { courseId, iconId }: { courseId: string; iconId: string },
): Promise<void> {
  const found = await findItsTraining(tx, courseId);

  if (found) {
    await systemDb(tx, found.organizationId)
      .update(tables.teamsTrainings)
      .set({ iconId })
      .where(matching.teamsTrainings({ iconId: { isNull: true }, id: found.trainingId }));
  }
}
