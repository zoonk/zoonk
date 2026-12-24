import "server-only";
import { translateSchoolMessage } from "@zoonk/ai/tasks/schools/translate-school-message";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import { changeSharedLibrary } from "../access/shared-library";
import { type HomeTranslation } from "./home-idea";

/** Internal workflow bridge: one call, once for each plan and language, and kept for every family after. */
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

  const [ask] = data.options;

  if (!ask?.trim() || !data.words.trim()) {
    throw new Error("The idea for home came back without its words.");
  }

  const said = JSON.stringify({ [to]: { ask, do: data.words } });

  await changeSharedLibrary(
    (db) => db.$queryRaw`
      UPDATE teaching_plans SET at_home_in = at_home_in || ${said}::jsonb
      WHERE id = ${planId}::uuid AND school_id = ${SHARED_LIBRARY}::uuid
      RETURNING id`,
  );

  revalidateCourseContent([SCHOOL_LIBRARY_CACHE_TAG]);
}
