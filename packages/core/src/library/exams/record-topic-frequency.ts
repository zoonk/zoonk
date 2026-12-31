import "server-only";
import { db, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { formatExamName } from "../../exams/exam-name";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { examStructureSchema, topicFrequencySchema } from "./blueprint-contract";
import { type PastTopicFrequency } from "./blueprint-past-contract";
import { listUnratedSubjects, needsTopicFrequency } from "./topic-frequency";
import { requireExamWording } from "./words/exam-publication";

type LookupSubject = { name: string; topics: string[] };

export type TopicFrequencyLookup = {
  board: string | null;
  /** Those of `subjects` that `board`'s other exams don't rank yet either. */
  boardSubjects: LookupSubject[];
  exam: string;
  subjects: LookupSubject[];
};

/** Internal workflow bridge: the blueprint must come from the research run that linked it. */
export async function findTopicFrequencyLookup({
  examBlueprintId,
}: {
  examBlueprintId: string;
}): Promise<TopicFrequencyLookup | null> {
  const blueprint = await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } });
  const structure = examStructureSchema.safeParse(blueprint?.structure).data;
  const topicFrequency = topicFrequencySchema.safeParse(blueprint?.topicFrequency).data ?? [];

  if (
    !blueprint ||
    blueprint.ownerId ||
    !structure ||
    !needsTopicFrequency({ now: new Date(), structure, topicFrequency })
  ) {
    return null;
  }

  const listSubjects = (board: boolean): LookupSubject[] =>
    listUnratedSubjects({ board, structure, topicFrequency }).map(({ name, topics }) => ({
      name,
      topics,
    }));

  return {
    board: blueprint.board,
    boardSubjects: blueprint.board ? listSubjects(true) : [],
    exam: formatExamName(blueprint),
    subjects: listSubjects(false),
  };
}

/** A subject keeps its own papers' ranking beside its board's, since each rates some of its topics. */
function toSubjectKey({
  name,
  scope,
}: Pick<PastTopicFrequency["subjects"][number], "name" | "scope">) {
  return `${scope ?? "exam"}:${name}`;
}

/** Internal workflow bridge: the blueprint must come from the research run that requested the lookup. */
export async function recordTopicFrequency({
  deferred,
  complete = true,
  examBlueprintId,
  subjects,
}: {
  deferred?: string[];
  complete?: boolean;
  examBlueprintId: string;
  subjects: PastTopicFrequency["subjects"];
}): Promise<void> {
  await db.transaction(async (tx) => {
    await lockSourceBlueprint(tx, examBlueprintId);

    const blueprint = await tx.query.examBlueprints.findFirst({
      columns: { structure: true },
      where: { id: examBlueprintId },
    });

    const earlier = examStructureSchema.safeParse(blueprint?.structure).data?.pastTopicFrequency;
    const found = new Set(subjects.map((subject) => toSubjectKey(subject)));
    const now = new Date();

    const pastTopicFrequency: PastTopicFrequency = {
      checkedAt: complete ? now.toISOString() : null,
      subjects: [
        ...(earlier?.subjects ?? []).filter((subject) => !found.has(toSubjectKey(subject))),
        ...subjects,
      ],
    };

    await tx.execute(sql`
      UPDATE exam_blueprints
      SET structure = jsonb_set(structure, '{pastTopicFrequency}', ${JSON.stringify(pastTopicFrequency)}::jsonb),
        updated_at = ${now}
      WHERE id = ${examBlueprintId}::uuid
    `);

    await requireExamWording(tx, examBlueprintId, { deferred, published: true });
  });

  revalidateCourseContent([getExamBlueprintCacheTag(examBlueprintId)]);
}
