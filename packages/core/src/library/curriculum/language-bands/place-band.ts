import "server-only";
import {
  type CourseLevel,
  type Plan,
  type TransactionClient,
  db,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../../../cache/tags";
import { readCourseStart } from "../../../goals/course-start-details";
import { readReachedLevel } from "../../../language/levels/reached-level";
import { markPlansChanged } from "../../../learner/_utils/mark-learner-changed";
import { type PlanGraph, parsePlanGraph, parsePlanSettings } from "../../../plans/path/plan-state";
import { listCoursePlans, loadAddedSkills, loadOldChapters } from "./band-inputs";
import { type PassedChapter, listPassedChapters } from "./passed-chapters";
import {
  type BandReplacement,
  type NewBandChapter,
  replaceBandInGraph,
  replaceBandInSettings,
  toNewEdge,
} from "./replace-band";

type Placing = {
  chapters: readonly NewBandChapter[];
  courseId: string;
  level: CourseLevel;
  /** By old chapter or topic, the place in `chapters` of the one that teaches it. */
  matches: Readonly<Record<string, number | null>>;
};

type OldChapters = Awaited<ReturnType<typeof loadOldChapters>>;

/** The old chapters give their places to the new ones; any the band got since follows them. */
async function moveChapters(
  tx: TransactionClient,
  { chapters, courseId, level, old }: Omit<Placing, "matches"> & { old: OldChapters },
): Promise<void> {
  await tx
    .delete(tables.courseChapters)
    .where(
      matching.courseChapters({
        chapterId: { in: old.map((chapter) => chapter.chapterId) },
        courseId,
      }),
    );

  const kept = await tx.query.courseChapters.findMany({
    columns: { chapterId: true, position: true },
    orderBy: { position: "desc" },
    where: { courseId, level },
  });

  const shift = chapters.length;

  for (const { chapterId, position } of kept) {
    // oxlint-disable-next-line no-await-in-loop -- From the last one, so no two ever share a place.
    await tx
      .update(tables.courseChapters)
      .set({ position: position + shift })
      .where(matching.courseChapters({ chapterId, courseId }));
  }

  await tx
    .insert(tables.courseChapters)
    .values(chapters.map(({ chapterId }, position) => ({ chapterId, courseId, level, position })));
}

/**
 * Each graph's own topics of the band: what its old chapters teach, and what's planned at its level
 * with no chapter yet. One another chapter of the course teaches keeps that chapter.
 */
async function createBandReader(
  tx: TransactionClient,
  { chapters, courseId, level, matches, old }: Placing & { old: OldChapters },
) {
  const { rows: elsewhere } = await tx.execute<{ id: string }>(sql`
    SELECT cs.skill_id AS id FROM course_chapters cc JOIN chapter_skills cs USING (chapter_id)
    WHERE cc.course_id = ${courseId}::uuid
    UNION
    SELECT ls.skill_id FROM course_chapters cc JOIN chapter_lessons cl USING (chapter_id)
    JOIN lesson_skills ls USING (lesson_id) WHERE cc.course_id = ${courseId}::uuid
  `);

  const taught = new Set(elsewhere.map((row) => row.id));

  const oldBySkill = new Map(
    [
      ...Map.groupBy(
        old.flatMap(({ chapterId, skillIds }) => skillIds.map((id) => ({ chapterId, id }))),
        (row) => row.id,
      ),
    ].map(([id, rows]) => [id, rows.map((row) => row.chapterId)] as const),
  );

  const replacedBy = new Map([
    ...old.map(({ chapterId }) => [chapterId, null] as const),
    ...Object.entries(matches).map(
      ([key, index]) =>
        [key, index === null ? null : (chapters[index]?.chapterId ?? null)] as const,
    ),
  ]);

  return async (graph: PlanGraph, primaryCourseId: string | null): Promise<BandReplacement> => {
    const own = graph.skills.filter(({ courseIds, skillId }) =>
      courseIds?.length
        ? courseIds.includes(courseId) && !taught.has(skillId)
        : primaryCourseId === courseId && !taught.has(skillId),
    );

    const planned = await tx.query.skills.findMany({
      columns: { id: true },
      where: { id: { in: own.map((skill) => skill.skillId) }, level },
    });

    const atLevel = new Set(planned.map((skill) => skill.id));

    return {
      chapters,
      courseId,
      oldChapterIds: old.map((chapter) => chapter.chapterId),
      oldChaptersBySkill: new Map(
        own.flatMap(({ skillId }) =>
          oldBySkill.has(skillId) || atLevel.has(skillId)
            ? [[skillId, oldBySkill.get(skillId) ?? []] as const]
            : [],
        ),
      ),
      replacedBy,
    };
  };
}

type BandReader = Awaited<ReturnType<typeof createBandReader>>;

/** The graphs kept for the next learner with the same goal, who would follow the old order. */
async function replaceInStoredGraphs(
  tx: TransactionClient,
  { courseId, readBand }: { courseId: string; readBand: BandReader },
): Promise<void> {
  const stored = await tx.query.languageSkillGraphs.findMany({
    columns: { graph: true, id: true, primaryCourseId: true },
    where: {
      OR: [
        { primaryCourseId: courseId },
        {
          RAW: (row) =>
            sql`${row.graph} @> ${JSON.stringify({ skills: [{ courseIds: [courseId] }] })}::jsonb`,
        },
      ],
    },
  });

  for (const row of stored) {
    const saved = parsePlanGraph(row.graph);
    // oxlint-disable-next-line no-await-in-loop -- One connection reads and writes each graph in turn.
    const band = await readBand(saved, row.primaryCourseId);
    const graph = replaceBandInGraph({ band, graph: saved });

    if (graph) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await tx
        .update(tables.languageSkillGraphs)
        .set({ graph })
        .where(matching.languageSkillGraphs({ id: row.id }));
    }
  }
}

/** Lessons of a new chapter the plan needs a row for: one the learner is past, or added by hand. */
async function addPlanItems(
  tx: TransactionClient,
  {
    items,
    planId,
    rows,
  }: {
    items: readonly { lessonId: string | null; position: number }[];
    planId: string;
    rows: readonly (PassedChapter | { chapter: NewBandChapter; level?: never; status: "todo" })[];
  },
): Promise<void> {
  const planned = new Set(items.map((item) => item.lessonId));
  const last = Math.max(-1, ...items.map((item) => item.position));

  const added = rows
    .flatMap(({ chapter, level, status }) => [
      ...chapter.lessons.map((lesson) => ({ chapter, lesson, status })),
      ...(chapter.reading
        ? [{ chapter, lesson: chapter.reading, status: level ? status : ("todo" as const) }]
        : []),
    ])
    .filter(({ lesson }) => !planned.has(lesson.id));

  if (added.length > 0) {
    await tx
      .insert(tables.planItems)
      .values(
        added.map(({ chapter, lesson, status }, index) => ({
          chapterId: chapter.chapterId,
          completedAt: status === "testedOut" ? new Date() : null,
          kind: "lesson" as const,
          lessonId: lesson.id,
          planId,
          position: last + 1 + index,
          skillId: chapter.skillId,
          status,
          titleSnapshot: lesson.title,
        })),
      );
  }
}

/** A goal started from the course's page begins at a chapter of it, and can end at one. */
async function moveCourseStart(
  tx: TransactionClient,
  { band, goal }: { band: BandReplacement; goal: { details: unknown; id: string } },
): Promise<void> {
  const details = isJsonObject(goal.details) ? goal.details : {};
  const start = readCourseStart(details);

  if (!start) {
    return;
  }

  const { chapterId, endChapterId } = start;

  const moved = {
    ...start,
    chapterId: chapterId && toNewEdge({ band, chapterId, edge: "start" }),
    ...(endChapterId && {
      endChapterId: toNewEdge({ band, chapterId: endChapterId, edge: "end" }),
    }),
  };

  await tx
    .update(tables.goals)
    .set({ details: { ...details, courseStart: moved } })
    .where(matching.goals({ id: goal.id }));
}

async function replaceInPlan(
  tx: TransactionClient,
  { added, plan, readBand }: { added: ReadonlySet<string>; plan: Plan; readBand: BandReader },
): Promise<void> {
  const goal = foundRow(
    await tx.query.goals.findFirst({
      columns: { details: true, id: true, primaryCourseId: true },
      where: { id: plan.goalId },
    }),
  );

  const settings = parsePlanSettings(plan.settings);
  const saved = parsePlanGraph(plan.graph);
  const band = await readBand(saved, goal.primaryCourseId);
  const graph = replaceBandInGraph({ added, band, graph: saved, settings });

  if (!graph) {
    return;
  }

  const next = {
    ...replaceBandInSettings({ added, band, settings }),
    levelReached: await readReachedLevel(tx, { graph: saved, planId: plan.id, settings }),
  };

  const items = await tx.query.planItems.findMany({
    columns: { chapterId: true, lessonId: true, position: true, status: true },
    where: { kind: "lesson", planId: plan.id },
  });

  const chosen = new Set(
    (next.chapterLessons ?? []).flatMap((choice) => (choice.included ? choice.chapterId : [])),
  );

  const passed = listPassedChapters({ band, items });

  await addPlanItems(tx, {
    items: await tx.query.planItems.findMany({
      columns: { lessonId: true, position: true },
      where: { planId: plan.id },
    }),
    planId: plan.id,
    rows: [
      ...passed,
      ...band.chapters.flatMap((chapter) =>
        chosen.has(chapter.chapterId) && !passed.some((each) => each.chapter === chapter)
          ? [{ chapter, status: "todo" as const }]
          : [],
      ),
    ],
  });

  await moveCourseStart(tx, { band, goal });

  await tx
    .update(tables.plans)
    .set({
      graph,
      settings: next,
      sourceSkillIds: [
        ...new Set([...plan.sourceSkillIds, ...graph.skills.map((skill) => skill.skillId)]),
      ].toSorted(),
      version: sql`${tables.plans.version} + 1`,
    })
    .where(matching.plans({ id: plan.id }));

  // What was offered or could be undone names the chapters that just left.
  await tx
    .update(tables.planChanges)
    .set({ status: "replaced" })
    .where(matching.planChanges({ planId: plan.id, status: "proposed" }));

  await tx
    .delete(tables.planChangeSnapshots)
    .where(matching.planChangeSnapshots({ change: { planId: plan.id } }));
}

/**
 * Swaps the band's chapters in one transaction with the stored graphs and every plan that follows
 * them, so nobody opens a course or a plan with a hole in it. Each plan keeps what the learner
 * finished, moved, left out or added; its path is laid out again afterwards
 * (`listPlansBehindCourse`). A second call for the same chapters changes nothing.
 */
export async function placeBand({ chapters, courseId, level, matches }: Placing): Promise<void> {
  await db.transaction(async (tx) => {
    const planIds = await listCoursePlans(tx, courseId);
    await markPlansChanged(tx, { planIds });

    const placed = await tx.query.courseChapters.findFirst({
      columns: { chapterId: true },
      where: { chapterId: { in: chapters.map((chapter) => chapter.chapterId) }, courseId },
    });

    if (placed) {
      return;
    }

    const old = await loadOldChapters(tx, { courseId, level });
    await moveChapters(tx, { chapters, courseId, level, old });

    // Once the old chapters left, what the course still teaches elsewhere stays in every plan.
    const readBand = await createBandReader(tx, { chapters, courseId, level, matches, old });
    await replaceInStoredGraphs(tx, { courseId, readBand });

    const added = await loadAddedSkills(tx, planIds);

    const plans =
      planIds.length > 0
        ? await tx.query.plans.findMany({ where: { id: { in: [...planIds] } } })
        : [];

    for (const plan of plans) {
      // oxlint-disable-next-line no-await-in-loop -- One connection reads and writes each plan in turn.
      await replaceInPlan(tx, { added: added.get(plan.id) ?? new Set(), plan, readBand });
    }
  });

  revalidateCourseContent([getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId)]);
}
