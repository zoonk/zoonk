import "server-only";
import { type CourseLevel, type TransactionClient, db, sql } from "@zoonk/db";
import { parsePlanChangePayload } from "../../../plans/_utils/plan-change-payload";
import { parsePlanSettings } from "../../../plans/path/plan-state";
import { type BandPlan } from "../band-outline";
import { getCourseBandContext } from "../course-outline-state";
import { type CurriculumScope } from "../curriculum-scope";
import { OLD_CHAPTER_SQL } from "./old-bands";

type BandRef = { courseId: string; level: CourseLevel };

type OldChapter = { chapterId: string; description: string; skillIds: string[]; title: string };

/** The band's chapters from before scenes, in course order, with every skill they or a lesson teach. */
export async function loadOldChapters(
  tx: TransactionClient,
  { courseId, level }: BandRef,
): Promise<OldChapter[]> {
  const { rows } = await tx.execute<OldChapter>(sql`
    SELECT ch.id AS "chapterId", ch.title, ch.description,
      array(
        SELECT skill_id::text FROM chapter_skills WHERE chapter_id = ch.id
        UNION
        SELECT ls.skill_id::text FROM chapter_lessons cl
        JOIN lesson_skills ls ON ls.lesson_id = cl.lesson_id WHERE cl.chapter_id = ch.id
      ) AS "skillIds"
    FROM course_chapters cc JOIN library_chapters ch ON ch.id = cc.chapter_id
    WHERE cc.course_id = ${courseId}::uuid AND cc.level = ${level}::"CourseLevel"
      AND ${OLD_CHAPTER_SQL}
    ORDER BY cc.position
  `);

  return rows;
}

/** The language plans that follow the course, whatever became of their goal. */
export async function listCoursePlans(tx: TransactionClient, courseId: string): Promise<string[]> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT p.id FROM plans p JOIN goals g ON g.id = p.goal_id
    WHERE g.kind = 'language' AND (
      g.primary_course_id = ${courseId}::uuid
      OR p.graph @> jsonb_build_object('skills', jsonb_build_array(
        jsonb_build_object('courseIds', jsonb_build_array(${courseId}::text))
      ))
    )
    ORDER BY p.id
  `);

  return rows.map((row) => row.id);
}

/** The topics learners added by name, by plan. */
export async function loadAddedSkills(
  tx: TransactionClient,
  planIds: readonly string[],
): Promise<Map<string, Set<string>>> {
  const changes = await tx.query.planChanges.findMany({
    columns: { payload: true, planId: true },
    where: { planId: { in: [...planIds] }, status: "applied" },
  });

  const added = new Map<string, Set<string>>();

  for (const { payload, planId } of changes) {
    for (const operation of parsePlanChangePayload(payload).operations) {
      if (operation.kind === "addSkills") {
        added.set(
          planId,
          (added.get(planId) ?? new Set()).union(
            new Set(operation.skills.map((skill) => skill.skillId)),
          ),
        );
      }
    }
  }

  return added;
}

type MatchSubject = { description: string; key: string; name: string };

export type BandRewrite = BandRef & {
  plan: BandPlan;
  scope: CurriculumScope;
  /** What to find a new chapter for; empty while no plan or stored graph teaches the band. */
  subjects: MatchSubject[];
};

/**
 * What writing the band again needs, or null once none of its chapters is old. It's asked for whole,
 * with the topics learners added by name, and told only the titles of chapters that stay: naming the
 * old ones would teach the new outline to avoid what it's there to teach.
 */
export async function loadBandRewrite({ courseId, level }: BandRef): Promise<BandRewrite | null> {
  const [context, old, course, planIds, stored] = await Promise.all([
    getCourseBandContext({ courseId, level }),
    loadOldChapters(db, { courseId, level }),
    db.query.courses.findFirst({ where: { id: courseId } }),
    listCoursePlans(db, courseId),
    db.query.languageSkillGraphs.findFirst({
      columns: { id: true },
      where: { primaryCourseId: courseId },
    }),
  ]);

  if (!course?.targetLanguage || old.length === 0) {
    return null;
  }

  const plans = await db.query.plans.findMany({
    columns: { settings: true },
    where: { id: { in: [...planIds] } },
  });

  const added = await loadAddedSkills(db, planIds);

  const moved = plans.flatMap((plan) =>
    (parsePlanSettings(plan.settings).chapterMoves ?? []).flatMap((move) => move.skillIds),
  );

  const outlined = new Set(old.flatMap((chapter) => chapter.skillIds));
  const asked = new Set([...added.values()].flatMap((ids) => [...ids]));

  const skills = await db.query.skills.findMany({
    columns: { description: true, id: true, name: true },
    where: { id: { in: [...new Set([...asked, ...moved])] }, level },
  });

  const kept = await listKeptTitles(courseId);

  return {
    courseId,
    level,
    plan: {
      audience: context.audience,
      country: context.country,
      courseTitle: context.title,
      extensions: [],
      level,
      material: null,
      // The first chapters of a course from zero carry its script's reading lessons.
      nextPosition: 0,
      otherChapterTitles: kept,
      product: null,
      skills: skills
        .filter((skill) => asked.has(skill.id))
        .map((skill) => ({ ...skill, key: skill.id })),
      taughtElsewhere: [],
      withoutTools: false,
      writesWholeBand: true,
    },
    scope: {
      audience: course.audience,
      country: course.country,
      generalGoal: null,
      language: course.language,
      ownerId: null,
      targetLanguage: course.targetLanguage,
      teamId: null,
    },
    subjects:
      planIds.length > 0 || stored
        ? [
            ...old.map(({ chapterId, description, title }) => ({
              description,
              key: chapterId,
              name: title,
            })),
            ...skills
              .filter((skill) => !outlined.has(skill.id))
              .map(({ description, id, name }) => ({ description, key: id, name })),
          ]
        : [],
  };
}

async function listKeptTitles(courseId: string): Promise<string[]> {
  const { rows } = await db.execute<{ title: string }>(sql`
    SELECT ch.title FROM course_chapters cc JOIN library_chapters ch ON ch.id = cc.chapter_id
    WHERE cc.course_id = ${courseId}::uuid AND NOT ${OLD_CHAPTER_SQL}
    ORDER BY cc.level, cc.position
  `);

  return rows.map((row) => row.title);
}
