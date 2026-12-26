import "server-only";
import { findAtHomeProblems } from "@zoonk/ai/tasks/schools/school-class-checks";
import { translateSchoolMessage } from "@zoonk/ai/tasks/schools/translate-school-message";
import { sql } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { logWarning } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { changeSharedLibrary } from "../access/shared-library";
import { type HomeTranslation } from "./home-idea";

/**
 * Internal workflow bridge: one call, once for each plan and language, and kept for every family after. It
 * passes what the idea it came from passed, or families go on reading that one.
 */
export async function translateHomeIdea({
  from,
  idea,
  planId,
  to,
}: HomeTranslation): Promise<void> {
  const { data } = await translateSchoolMessage({
    analytics: { contentScope: "shared" },
    country: null,
    from,
    options: [idea.ask],
    to,
    words: idea.do,
  });

  const translated = { ask: data.options[0] ?? "", do: data.words };
  const problems = findAtHomeProblems(translated, { isTranslated: true });

  if (problems.length > 0) {
    logWarning("A translated idea for home was left out", {
      extra: { planId, problems: problems.map(({ problem }) => problem), to },
    });
  }

  // Null is kept too, so what nobody would send home isn't paid for again.
  const said = JSON.stringify({ [to]: problems.length > 0 ? null : translated });

  await changeSharedLibrary((db) =>
    db.execute(sql`
      UPDATE teaching_plans SET at_home_in = at_home_in || ${said}::jsonb
      WHERE id = ${planId}::uuid AND school_id = ${SHARED_LIBRARY}::uuid
      RETURNING id`),
  );

  revalidateCourseContent([SCHOOL_LIBRARY_CACHE_TAG]);
}
