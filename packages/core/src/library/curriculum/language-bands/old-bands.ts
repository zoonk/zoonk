import "server-only";
import { type CourseLevel, db, sql } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { COMPANY_WRITER } from "../../courses/whole-course";
import { getSceneKey } from "../../language/scene-lesson-identity";

/**
 * A chapter `ch` outlined before language chapters closed with a scene, which every one has since.
 * It's what tells an old band from a new one, so a band outlined again is never listed again.
 */
export const OLD_CHAPTER_SQL = sql`(
  ch.owner_id IS NULL AND ch.organization_id IS NULL AND NOT EXISTS (
    SELECT 1 FROM chapter_lessons closing JOIN library_lessons scene ON scene.id = closing.lesson_id
    WHERE closing.chapter_id = ch.id AND starts_with(scene.identity_key, ${getSceneKey("")})
  )
)`;

/** The Library's shared language courses `c`: a company or a learner decides what theirs teach. */
const SHARED_LANGUAGE_COURSE_SQL = sql`(
  c.format = 'language' AND c.target_language IS NOT NULL AND c.user_id IS NULL
  AND c.visibility = 'public' AND c.archived_at IS NULL AND c.instrument IS NULL AND NOT c.is_pinned
  AND c.model IS DISTINCT FROM ${COMPANY_WRITER}
  AND EXISTS (
    SELECT 1 FROM organizations o WHERE o.id = c.organization_id AND o.slug = ${AI_ORG_SLUG}
  )
)`;

/** A course an exam's learners study too, whose chapters follow what the exam asks. */
const TAUGHT_FOR_EXAM_SQL = sql`(
  EXISTS (
    SELECT 1 FROM goals g LEFT JOIN plans p ON p.goal_id = g.id
    WHERE g.kind <> 'language' AND (
      g.primary_course_id = c.id
      OR p.graph @> jsonb_build_object('skills', jsonb_build_array(
        jsonb_build_object('courseIds', jsonb_build_array(c.id::text))
      ))
    )
  )
  OR EXISTS (
    SELECT 1 FROM localized_exam_skill_graphs e
    WHERE e.graph @> jsonb_build_object('skills', jsonb_build_array(
      jsonb_build_object('courseIds', jsonb_build_array(c.id::text))
    ))
  )
)`;

export type OldLanguageBand = {
  chapters: number;
  courseId: string;
  /** Left alone, since an exam's learners study this course too. */
  forExam: boolean;
  language: string;
  /** Learners, staff and test accounts left out, whose plan holds a lesson of it. */
  learners: number;
  level: CourseLevel;
  /** Plans that hold a lesson of it, staff's included. */
  plans: number;
  targetLanguage: string;
  title: string;
  writtenLessons: number;
};

/** The bands an older outline wrote, the ones most learners are on first, then the lowest. */
export async function listOldLanguageBands(): Promise<OldLanguageBand[]> {
  const { rows } = await db.execute<OldLanguageBand>(sql`
    WITH old AS MATERIALIZED (
      SELECT cc.course_id, cc.level, cc.chapter_id
      FROM course_chapters cc
      JOIN courses c ON c.id = cc.course_id
      JOIN library_chapters ch ON ch.id = cc.chapter_id
      WHERE cc.level <> 'overview' AND ${SHARED_LANGUAGE_COURSE_SQL} AND ${OLD_CHAPTER_SQL}
    ), written AS (
      SELECT old.course_id, old.level, count(DISTINCT old.chapter_id)::int AS chapters,
        (count(DISTINCT l.id) FILTER (WHERE l.content_status = 'completed'))::int AS lessons
      FROM old
      LEFT JOIN chapter_lessons cl ON cl.chapter_id = old.chapter_id
      LEFT JOIN library_lessons l ON l.id = cl.lesson_id
      GROUP BY old.course_id, old.level
    ), studied AS (
      SELECT old.course_id, old.level, count(DISTINCT p.id)::int AS plans,
        (count(DISTINCT g.user_id) FILTER (WHERE NOT u.analytics_disabled))::int AS learners
      FROM old
      JOIN plan_items i ON i.chapter_id = old.chapter_id
      JOIN plans p ON p.id = i.plan_id
      JOIN goals g ON g.id = p.goal_id AND g.status = 'active'
      JOIN users u ON u.id = g.user_id
      GROUP BY old.course_id, old.level
    )
    SELECT c.id AS "courseId", c.title, c.language, c.target_language AS "targetLanguage",
      w.level, w.chapters, w.lessons AS "writtenLessons",
      coalesce(s.plans, 0) AS plans, coalesce(s.learners, 0) AS learners,
      ${TAUGHT_FOR_EXAM_SQL} AS "forExam"
    FROM written w
    JOIN courses c ON c.id = w.course_id
    LEFT JOIN studied s ON s.course_id = w.course_id AND s.level = w.level
    ORDER BY learners DESC, plans DESC, w.level, c.id
  `);

  return rows;
}

/**
 * Active plans whose next lessons are still in chapters that left their course, in the order they
 * were made. One the learner has open, or added to their plan by hand, is theirs to finish.
 */
export async function listPlansBehindCourse(courseId?: string): Promise<string[]> {
  const { rows } = await db.execute<{ goalId: string }>(sql`
    SELECT DISTINCT g.id AS "goalId"
    FROM plan_items i
    JOIN plans p ON p.id = i.plan_id
    JOIN goals g ON g.id = p.goal_id
    JOIN library_chapters ch ON ch.id = i.chapter_id
    WHERE g.kind = 'language' AND g.status = 'active' AND i.kind = 'lesson' AND i.status = 'todo'
      AND ch.target_language = g.target_language AND ${OLD_CHAPTER_SQL}
      AND (${courseId ?? null}::uuid IS NULL OR g.primary_course_id = ${courseId ?? null}::uuid)
      AND NOT EXISTS (SELECT 1 FROM course_chapters cc WHERE cc.chapter_id = ch.id)
      AND NOT EXISTS (
        SELECT 1 FROM study_session_blocks b JOIN study_sessions s ON s.id = b.session_id
        WHERE s.goal_id = g.id AND b.status = 'active' AND b.started_at IS NOT NULL
          AND b.payload ->> 'planItemId' = i.id::text
      )
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(coalesce(p.settings -> 'chapterLessons', '[]')) kept
        WHERE (kept ->> 'included')::boolean AND kept -> 'lessonIds' ? i.lesson_id::text
      )
    ORDER BY g.id
  `);

  return rows.map((row) => row.goalId);
}
