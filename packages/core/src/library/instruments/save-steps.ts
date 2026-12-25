import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { toStepData } from "../lessons/_utils/step-data";
import { startLessonVersion } from "../lessons/lesson-versions";
import { STEP_CONTRACT_VERSION } from "../steps/contract/step-contract";
import { instrumentProvenance } from "./instrument-provenance";
import { type InstrumentId } from "./play-contract";
import { type SavedLesson } from "./save-instrument-course";
import { savePictures } from "./save-pictures";

/** A changed lesson publishes a new version, so a learner in the middle of one finishes theirs. */
export async function saveSteps(
  tx: TransactionClient,
  {
    instrument,
    lessons,
    skillIds,
  }: {
    instrument: InstrumentId;
    lessons: readonly SavedLesson[];
    skillIds: ReadonlyMap<string, string>;
  },
) {
  const versions = new Map<string, number>();

  const pictureIds = await savePictures(tx, {
    pictures: lessons.flatMap(({ steps }) => steps.flatMap(({ picture }) => picture ?? [])),
    provenance: instrumentProvenance({ instrument, version: "drawing" }),
  });

  for (const lesson of lessons) {
    // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
    versions.set(lesson.id, lesson.isNew ? 1 : await startLessonVersion(tx, lesson.id));
  }

  const rows = lessons.flatMap((lesson) =>
    lesson.steps.map(({ content, kind, picture }, position) => ({
      ...toStepData({
        content,
        contractVersion: STEP_CONTRACT_VERSION,
        kind,
        mediaAssetId: picture && pictureIds.get(picture.url),
        position,
        provenance: instrumentProvenance({ instrument, version: lesson.version }),
        skillId: skillIds.get(lesson.key),
      }),
      lessonId: lesson.id,
      position,
      version: versions.get(lesson.id) ?? 1,
    })),
  );

  if (rows.length > 0) {
    await tx.insert(tables.steps).values(rows);
  }
}
