import "server-only";
import { db, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { formatExamName } from "../../exams/exam-name";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { examStructureSchema, topicFrequencySchema } from "./blueprint-contract";
import { type PastTopicFrequency } from "./blueprint-past-contract";
import { WITH_EXAM, toExamReading } from "./exam-reading";
import { listSubjectsToLookUp } from "./topic-frequency";
import { requireExamWording } from "./words/exam-publication";

type LookupSubject = { name: string; topics: string[] };

export type TopicFrequencyLookup = {
  board: string | null;
  /** The ones to look up in `board`'s other exams, which nothing ranks yet. */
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
  const blueprint = await db.query.examBlueprints.findFirst({
    where: { id: examBlueprintId },
    with: WITH_EXAM,
  });

  const structure = examStructureSchema.safeParse(blueprint?.structure).data;
  const topicFrequency = topicFrequencySchema.safeParse(blueprint?.topicFrequency).data ?? [];

  if (!blueprint || blueprint.ownerId || !structure) {
    return null;
  }

  const due = listSubjectsToLookUp({ now: new Date(), structure, topicFrequency });
  const boardSubjects = blueprint.board ? due.board : [];

  return boardSubjects.length + due.own.length > 0
    ? {
        board: blueprint.board,
        boardSubjects: boardSubjects.map(({ name, topics }) => ({ name, topics })),
        exam: formatExamName(toExamReading(blueprint)),
        subjects: due.own.map(({ name, topics }) => ({ name, topics })),
      }
    : null;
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
    const checkedAt = complete ? now.toISOString() : null;

    const pastTopicFrequency: PastTopicFrequency = {
      boardCheckedAt: checkedAt,
      checkedAt,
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
