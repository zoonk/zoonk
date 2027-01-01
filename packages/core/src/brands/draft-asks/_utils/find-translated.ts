import "server-only";
import { db } from "@zoonk/db";
import { findPageLesson } from "../../lesson-drafts/_utils/find-page-lesson";
import { draftAskInputSchema } from "../contract";

/** The course on the page a draft says in another language, or null for a lesson of its own. */
export async function findTranslated({
  draftId,
  organizationId,
}: {
  draftId: string;
  organizationId: string;
}): Promise<string | null> {
  const ask = await db.query.brandDraftAsks.findFirst({
    columns: { input: true },
    where: { id: draftId, kind: "language", organizationId },
  });

  const input = ask && draftAskInputSchema.parse(ask.input);

  const lesson =
    input?.kind === "language"
      ? await findPageLesson({ lessonId: input.lessonId, organizationId })
      : null;

  return lesson?.course.placeId ?? null;
}
