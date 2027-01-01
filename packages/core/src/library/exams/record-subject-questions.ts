import "server-only";
import { db, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { formatExamName } from "../../exams/exam-name";
import { type ExamStructure, examEditionSchema, examStructureSchema } from "./blueprint-contract";
import { WITH_EXAM, toExamReading } from "./exam-reading";
import { needsPastQuestions } from "./subject-questions";
import { requireExamWording } from "./words/exam-publication";

export type SubjectQuestionsLookup = {
  board: string | null;
  exam: string;
  subjects: string[];
  total: number | null;
};

/** Internal workflow bridge: the blueprint must come from the research run that linked it. */
export async function findSubjectQuestionsLookup({
  examBlueprintId,
}: {
  examBlueprintId: string;
}): Promise<SubjectQuestionsLookup | null> {
  const blueprint = await db.query.examBlueprints.findFirst({
    where: { id: examBlueprintId },
    with: WITH_EXAM,
  });

  const structure = examStructureSchema.safeParse(blueprint?.structure).data;

  if (
    !blueprint ||
    blueprint.ownerId ||
    !structure ||
    !needsPastQuestions({ now: new Date(), structure })
  ) {
    return null;
  }

  return {
    board: blueprint.board,
    exam: formatExamName(toExamReading(blueprint)),
    subjects: structure.subjects.map((subject) => subject.name),
    total:
      structure.mock?.totalQuestions ??
      examEditionSchema.safeParse(blueprint.edition).data?.questionCount ??
      null,
  };
}

/** Internal workflow bridge: the blueprint must come from the research run that requested the lookup. */
export async function recordSubjectQuestions({
  deferred,
  board,
  edition,
  examBlueprintId,
  questions,
  source,
  subjects,
}: {
  deferred?: string[];
  board: string | null;
  edition: string | null;
  examBlueprintId: string;
  questions: readonly (number | null)[];
  source: { title: string | null; url: string } | null;
  subjects: readonly string[];
}): Promise<void> {
  const blueprint = await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } });
  const structure = examStructureSchema.safeParse(blueprint?.structure).data;

  if (!blueprint || !structure) {
    return;
  }

  const counted = subjects.flatMap((name, index) => {
    const count = questions[index];
    return count === undefined || count === null ? [] : [{ name, questions: count }];
  });

  const now = new Date();

  const pastQuestions: NonNullable<ExamStructure["pastQuestions"]> = {
    board: counted.length > 0 ? board : null,
    checkedAt: now.toISOString(),
    edition: counted.length > 0 ? edition : null,
    source: counted.length > 0 ? source : null,
    subjects: counted,
  };

  await db.transaction(async (tx) => {
    await tx.execute(sql`
      UPDATE exam_blueprints
      SET structure = jsonb_set(structure, '{pastQuestions}', ${JSON.stringify(pastQuestions)}::jsonb),
        updated_at = ${now}
      WHERE id = ${examBlueprintId}::uuid
    `);

    await requireExamWording(tx, examBlueprintId, { deferred, published: true });
  });

  revalidateCourseContent([getExamBlueprintCacheTag(examBlueprintId)]);
}
