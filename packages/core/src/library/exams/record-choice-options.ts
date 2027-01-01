import "server-only";
import { db, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { formatExamName } from "../../exams/exam-name";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { type ExamStructure, examStructureSchema } from "./blueprint-contract";
import { WITH_EXAM, toExamReading } from "./exam-reading";

const RETRY_AFTER_DAYS = 30;

export type ChoiceOptionsLookup = { board: string | null; exam: string };

function needsPastOptions({ now, structure }: { now: Date; structure: ExamStructure }): boolean {
  const unstated = structure.formats.some(
    (format) => format.kind === "multipleChoice" && format.options === null,
  );

  const past = structure.pastOptions;

  if (!unstated || past?.options) {
    return false;
  }

  return (
    !past || now.getTime() - new Date(past.checkedAt).getTime() >= RETRY_AFTER_DAYS * MS_PER_DAY
  );
}

/** Internal workflow bridge: the blueprint must come from the research run that linked it. */
export async function findChoiceOptionsLookup({
  examBlueprintId,
  now = new Date(),
}: {
  examBlueprintId: string;
  now?: Date;
}): Promise<ChoiceOptionsLookup | null> {
  const blueprint = await db.query.examBlueprints.findFirst({
    where: { id: examBlueprintId },
    with: WITH_EXAM,
  });

  const structure = examStructureSchema.safeParse(blueprint?.structure).data;

  if (!blueprint || blueprint.ownerId || !structure || !needsPastOptions({ now, structure })) {
    return null;
  }

  return { board: blueprint.board, exam: formatExamName(toExamReading(blueprint)) };
}

/** Internal workflow bridge: the blueprint must come from the research run that requested the lookup. */
export async function recordChoiceOptions({
  board,
  examBlueprintId,
  now = new Date(),
  options,
  source,
}: {
  board: string | null;
  examBlueprintId: string;
  now?: Date;
  options: number | null;
  source: { url: string } | null;
}): Promise<void> {
  const pastOptions: NonNullable<ExamStructure["pastOptions"]> = {
    board: options === null ? null : board,
    checkedAt: now.toISOString(),
    options,
    source: options === null ? null : source,
  };

  await db.transaction(async (tx) => {
    await lockSourceBlueprint(tx, examBlueprintId);

    await tx.execute(sql`
    UPDATE exam_blueprints
    SET structure = jsonb_set(structure, '{pastOptions}', ${JSON.stringify(pastOptions)}::jsonb),
      updated_at = ${now}
    WHERE id = ${examBlueprintId}::uuid
  `);
  });

  revalidateCourseContent([getExamBlueprintCacheTag(examBlueprintId)]);
}
