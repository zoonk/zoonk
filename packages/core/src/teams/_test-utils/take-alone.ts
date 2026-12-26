import { tables } from "@zoonk/db";
import { type TeamsWorld } from "./teams-world";

/** Nina did every lesson of the refunds course on her own, its last one a test. */
export async function takeAlone({ db: client, people, refunds }: TeamsWorld): Promise<void> {
  const parts = refunds.lessons.map(({ id }, position) => ({
    doneAt: new Date(),
    isCheck: position === refunds.lessons.length - 1,
    language: "en",
    lessonId: id,
    lessonVersion: 1,
    position,
    trainingId: refunds.trainingId,
    userId: people.nina.userId,
  }));

  await client.insert(tables.teamsOwnParts).values(parts);
}
