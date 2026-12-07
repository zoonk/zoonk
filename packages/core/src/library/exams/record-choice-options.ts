import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { formatExamName } from "../../exams/exam-name";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { type ExamStructure, examStructureSchema } from "./blueprint-contract";
import { requireExamWording } from "./words/exam-publication";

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
  const blueprint = await prisma.examBlueprint.findUnique({ where: { id: examBlueprintId } });
  const structure = examStructureSchema.safeParse(blueprint?.structure).data;

  if (!blueprint || blueprint.ownerId || !structure || !needsPastOptions({ now, structure })) {
    return null;
  }

  return { board: blueprint.board, exam: formatExamName(blueprint) };
}

/** Internal workflow bridge: the blueprint must come from the research run that requested the lookup. */
export async function recordChoiceOptions({
  deferred,
  board,
  edition,
  examBlueprintId,
  now = new Date(),
  options,
  source,
}: {
  deferred?: string[];
  board: string | null;
  edition: string | null;
  examBlueprintId: string;
  now?: Date;
  options: number | null;
  source: { title: string | null; url: string } | null;
}): Promise<void> {
  const pastOptions: NonNullable<ExamStructure["pastOptions"]> = {
    board: options === null ? null : board,
    checkedAt: now.toISOString(),
    edition: options === null ? null : edition,
    options,
    source: options === null ? null : source,
  };

  await prisma.$transaction(async (tx) => {
    await lockSourceBlueprint(tx, examBlueprintId);

    await requireExamWording(tx, examBlueprintId, {
      deferred,
      publishedAt: now,
      structure: { pastOptions },
    });

    await tx.$executeRaw`
    UPDATE exam_blueprints
    SET structure = jsonb_set(structure, '{pastOptions}', ${JSON.stringify(pastOptions)}::jsonb),
      updated_at = ${now}
    WHERE id = ${examBlueprintId}::uuid
  `;
  });

  revalidateCacheTags([getExamBlueprintCacheTag(examBlueprintId)]);
}
