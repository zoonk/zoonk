import {
  languageCourseRewriteWorkflow,
  startLanguageCourseRepair,
} from "@/workflows/staff/language-course-repair-workflow";
import { listOldLanguageBands } from "@zoonk/core/library/curriculum/language-bands/old-bands";
import { db, sql } from "@zoonk/db";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

const OLD_CHAPTER_SQL = sql`(
  ch.owner_id IS NULL AND ch.organization_id IS NULL AND NOT EXISTS (
    SELECT 1 FROM chapter_lessons closing JOIN library_lessons scene ON scene.id = closing.lesson_id
    WHERE closing.chapter_id = ch.id AND starts_with(scene.identity_key, 'scene:')
  )
)`;

/** The shared chapters of a language course as they are now, with where each lesson came from. */
async function readChapters(target: string, language: string) {
  const { rows } = await db.execute<Record<string, unknown>>(sql`
    SELECT c.title AS course, cc.level, cc.position, ch.title, ch.outline_status AS outline,
      ch.created_at AS made, ${OLD_CHAPTER_SQL} AS old, left(ch.identity_key, 90) AS identity,
      ch.home_course_id = c.id AS "homeHere",
      (SELECT json_agg(json_build_object('title', l.title, 'key', split_part(l.identity_key, ':', 1),
        'made', l.created_at, 'status', l.content_status, 'aside', l.set_aside_at IS NOT NULL) ORDER BY cl.position)
       FROM chapter_lessons cl JOIN library_lessons l ON l.id = cl.lesson_id WHERE cl.chapter_id = ch.id) AS lessons,
      (SELECT json_agg(json_build_object('name', s.name, 'level', s.cefr_level)) FROM chapter_skills gsc
        JOIN skills s ON s.id = gsc.skill_id WHERE gsc.chapter_id = ch.id) AS skills
    FROM course_chapters cc
    JOIN courses c ON c.id = cc.course_id
    JOIN library_chapters ch ON ch.id = cc.chapter_id
    WHERE c.target_language = ${target} AND c.language = ${language} AND c.visibility = 'public'
      AND c.format = 'language' AND ch.owner_id IS NULL AND ch.organization_id IS NULL
    ORDER BY c.id, cc.level, cc.position
  `);

  return rows;
}

/**
 * Only in a test version nobody merges, behind Vercel's login: lays out again the language courses
 * its copied database holds from before. `?course=<id>` takes one, `?course=all` every one.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const course = searchParams.get("course");
  const chapters = searchParams.get("chapters");

  if (chapters) {
    const [target = "", language = ""] = chapters.split("-");
    return NextResponse.json({ chapters: await readChapters(target, language) });
  }

  const bands = await listOldLanguageBands();

  if (course === "all") {
    return NextResponse.json({ runId: await startLanguageCourseRepair() });
  }

  if (course) {
    const levels = bands
      .filter((band) => band.courseId === course && !band.forExam)
      .map((band) => band.level);

    const run = await start(languageCourseRewriteWorkflow, [{ courseId: course, levels }]);
    return NextResponse.json({ levels, runId: run.runId });
  }

  return NextResponse.json({ bands });
}
