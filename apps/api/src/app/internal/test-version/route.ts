import {
  languageCourseRewriteWorkflow,
  startLanguageCourseRepair,
} from "@/workflows/staff/language-course-repair-workflow";
import { listOldLanguageBands } from "@zoonk/core/library/curriculum/language-bands/old-bands";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only in a test version nobody merges, behind Vercel's login: lays out again the language courses
 * its copied database holds from before. `?course=<id>` takes one, `?course=all` every one.
 */
export async function GET(request: Request) {
  const course = new URL(request.url).searchParams.get("course");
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
