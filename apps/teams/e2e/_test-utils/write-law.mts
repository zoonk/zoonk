import {
  listLawJobs,
  outlineLaw,
  readOurs,
  runLaw,
} from "../../../../packages/core/src/teams/_test-utils/law-jobs";
import { findOurCompany } from "../../../../packages/core/src/teams/our-company";
import { writeDrawnLesson } from "../../../../packages/core/src/teams/seed/write-drawn-lesson";
import { closeDatabase, db, foundRow, matching, tables } from "../../../../packages/db/src/index";

/** A sample company's lesson stands for each, which is what a run leaves, with no model asked. */
const DRAWN = "answer-first";

const [step = "", cardId = ""] = process.argv.slice(2);

async function forget(): Promise<void> {
  const organizationId = foundRow(await findOurCompany());

  const ours = await db.query.teamsTrainings.findMany({
    where: { cardId, organizationId },
    with: { editions: true },
  });

  await db
    .delete(tables.courses)
    .where(
      matching.courses({
        id: { in: ours.flatMap(({ editions }) => editions.map(({ courseId }) => courseId)) },
      }),
    );

  const named = { identityKey: { like: `teams-law:${cardId}%` }, organizationId };
  await db.delete(tables.lessons).where(matching.lessons(named));
  await db.delete(tables.chapters).where(matching.chapters(named));
  await db.delete(tables.skills).where(matching.skills(named));

  await db
    .delete(tables.teamsTrainings)
    .where(matching.teamsTrainings({ id: { in: ours.map(({ id }) => id) } }));
}

async function writeSome(isAll: boolean): Promise<void> {
  const { courses } = await readOurs(cardId);
  const lessons = foundRow(courses[0]).lessons.filter(({ isWritten }) => !isWritten);

  for (const { id } of isAll ? lessons : lessons.slice(0, 1)) {
    // oxlint-disable-next-line no-await-in-loop -- Each draws into the same library of pictures.
    await writeDrawnLesson({ key: DRAWN, lessonId: id });
  }

  if (isAll) {
    await runLaw(foundRow((await listLawJobs(cardId)).at(-1)));
  }
}

if (step === "name") {
  await forget();
  await outlineLaw(cardId);
} else {
  await writeSome(step === "all");
}

await closeDatabase();
