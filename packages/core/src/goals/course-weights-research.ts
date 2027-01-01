import { type CourseWeightsFinding } from "@zoonk/ai/tasks/research/find-course-weights";
import "server-only";
import { db, sql, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { getCutoffTarget, readText } from "../exams/cutoffs/cutoff-target";
import { formatExamName } from "../exams/exam-name";
import { oweAskedLessons } from "../follow-ups/owe-asked-lessons";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { examStructureSchema } from "../library/exams/blueprint-contract";
import { WITH_EXAM, toExamReading } from "../library/exams/exam-reading";
import { requireExamWording } from "../library/exams/words/exam-publication";
import { readLearnerExamStructure, toLearnerBlueprint } from "../library/exams/words/learner-exam";
import { lockSourceBlueprint } from "../plans/_utils/plan-source-publication";
import { type CourseWeights, readCourseWeightSubjects } from "../plans/path/course-weights";

export type CourseWeightsLookup = {
  course: string;
  exam: string;
  examBlueprintId: string;
  institution: string;
  key: string;
  subjects: string[];
  year: number;
};

function isLookedUp({
  course,
  details,
  institution,
}: {
  course: string;
  details: Record<string, unknown>;
  institution: string;
}): boolean {
  const stored = isJsonObject(details.courseWeights) ? details.courseWeights : null;

  return (
    readText(stored?.course) !== null &&
    normalizeString(readText(stored?.course) ?? "") === normalizeString(course) &&
    normalizeString(readText(stored?.institution) ?? "") === normalizeString(institution)
  );
}

/** Workflow bridge: the goal comes from the research run that linked its notice. */
export async function findCourseWeightsLookup({
  goalId,
  year,
}: {
  goalId: string;
  year: number;
}): Promise<CourseWeightsLookup | null> {
  const goal = await db.query.goals.findFirst({
    columns: { details: true, kind: true },
    where: { id: goalId },
    with: { examBlueprint: { with: WITH_EXAM } },
  });

  const blueprint = goal?.examBlueprint && toExamReading(goal.examBlueprint);
  const details = isJsonObject(goal?.details) ? goal.details : {};
  const target = blueprint ? getCutoffTarget({ details, role: blueprint.role }) : null;
  const structure = examStructureSchema.safeParse(blueprint?.structure).data;

  if (
    goal?.kind !== "exam" ||
    !blueprint ||
    blueprint.ownerId ||
    !target?.course ||
    !target.institution ||
    !structure ||
    structure.subjects.length === 0 ||
    isLookedUp({ course: target.course, details, institution: target.institution })
  ) {
    return null;
  }

  return {
    course: target.course,
    exam: formatExamName(blueprint),
    examBlueprintId: blueprint.id,
    institution: target.institution,
    key: target.key,
    subjects: structure.subjects.map((subject) => subject.name),
    year,
  };
}

/** Writes only `courseWeights`, so answers the learner gives meanwhile are never overwritten. */
async function copyToGoal({
  goalId,
  lookup,
  stored,
}: {
  goalId: string;
  lookup: CourseWeightsLookup;
  stored: Pick<CourseWeights, "edition" | "status"> & {
    sourceTitle: string | null;
    sourceUrl: string | null;
    subjects: unknown;
  };
}): Promise<void> {
  const goal = await db.query.goals.findFirst({
    columns: { language: true, userId: true },
    where: { id: goalId },
    with: { examBlueprint: { with: WITH_EXAM } },
  });

  if (!goal?.examBlueprint || goal.examBlueprint.id !== lookup.examBlueprintId) {
    return;
  }

  const blueprint = await toLearnerBlueprint({
    blueprint: toExamReading(goal.examBlueprint),
    language: goal.language,
    wording: "store",
  });

  const official = examStructureSchema.safeParse(goal.examBlueprint.structure).data?.subjects ?? [];
  const localized = readLearnerExamStructure(blueprint)?.subjects ?? [];
  const byName = new Map(official.map(({ name }, index) => [name, localized[index]?.name]));

  const courseWeights: CourseWeights = {
    course: lookup.course,
    edition: stored.edition,
    institution: lookup.institution,
    source: stored.sourceUrl ? { title: stored.sourceTitle, url: stored.sourceUrl } : null,
    status: stored.status,
    subjects: readCourseWeightSubjects(stored.subjects).flatMap(({ name, weight }) => {
      const translated = byName.get(name);
      return translated ? [{ name: translated, weight }] : [];
    }),
  };

  const marker = { goalIds: [goalId], planInputs: true, userId: goal.userId };

  const saved = await writeLearnerChange(marker, async (tx) => {
    const current = await tx.query.goals.findFirst({ where: { id: goalId } });
    const details = isJsonObject(current?.details) ? current.details : {};

    if (
      !current ||
      current.examBlueprintId !== lookup.examBlueprintId ||
      getCutoffTarget({ details, role: null })?.key !== lookup.key ||
      isLookedUp({ course: lookup.course, details, institution: lookup.institution })
    ) {
      return unchanged(false);
    }

    const { rowCount } = await tx.execute<never>(sql`
      UPDATE goals
      SET details = jsonb_set(details, '{courseWeights}', ${JSON.stringify(courseWeights)}::jsonb),
        updated_at = ${new Date()}
      WHERE id = ${goalId}::uuid
        AND details->'courseWeights' IS DISTINCT FROM ${JSON.stringify(courseWeights)}::jsonb
    `);

    const updated = rowCount ?? 0;

    if (updated === 0) {
      return unchanged(false);
    }

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { goalId }, kind: "refreshPath" }],
      userId: goal.userId,
    });

    await oweAskedLessons({ db: tx, goalId });

    return true;
  });

  if (saved) {
    revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
  }
}

/** Workflow bridge: the lookup comes from `findCourseWeightsLookup`. */
export async function copyStoredCourseWeights({
  goalId,
  lookup,
}: {
  goalId: string;
  lookup: CourseWeightsLookup;
}): Promise<boolean> {
  const stored = await db.query.examCourseWeights.findFirst({
    where: { examBlueprintId: lookup.examBlueprintId, targetKey: lookup.key, year: lookup.year },
  });

  if (!stored) {
    return false;
  }

  await copyToGoal({ goalId, lookup, stored });
  return true;
}

/**
 * Workflow bridge: the lookup comes from `findCourseWeightsLookup`. Two lookups at once keep the
 * first answer.
 */
export async function recordCourseWeights({
  deferred,
  finding,
  goalId,
  lookup,
  provenance,
}: {
  deferred?: string[];
  finding: CourseWeightsFinding;
  goalId: string;
  lookup: CourseWeightsLookup;
  provenance: { model: string; promptVersion: string; runId: string };
}): Promise<void> {
  const subjects = lookup.subjects.flatMap((name, index) => {
    const weight = finding.weights[index];
    return weight === undefined ? [] : [{ name, weight }];
  });

  const found = finding.status === "found" && subjects.length === lookup.subjects.length;

  await db.transaction(async (tx) => {
    await lockSourceBlueprint(tx, lookup.examBlueprintId);

    if (found) {
      await requireExamWording(tx, lookup.examBlueprintId, {
        captions: [finding.edition, finding.source.title].flatMap((text) =>
          text ? [{ kind: "cutoffCaption", text }] : [],
        ),
        deferred,
      });
    }

    await tx
      .insert(tables.examCourseWeights)
      .values({
        edition: found ? finding.edition : null,
        examBlueprintId: lookup.examBlueprintId,
        model: provenance.model,
        promptVersion: provenance.promptVersion,
        runId: provenance.runId,
        sourceTitle: found ? finding.source.title : null,
        sourceUrl: found ? finding.source.url : null,
        status: found ? "found" : "unknown",
        subjects: found ? subjects : [],
        targetKey: lookup.key,
        year: lookup.year,
      })
      .onConflictDoNothing();
  });

  await copyStoredCourseWeights({ goalId, lookup });
}
