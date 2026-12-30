import "server-only";
import { db, foundRow } from "@zoonk/db";
import { capitalizeFirst } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { pickSiteLanguage } from "../_utils/site-language";
import { isCompanyFull } from "../billing/full-bills";
import { createTeamCourse, oweTeamCourse } from "./create-team-course";
import { MAX_COURSE_WORDS } from "./line-limits";

const askSchema = z.union([
  /** One of the team's own, asked for again once its writing failed. */
  z.strictObject({ courseId: uuidSchema() }),
  z.strictObject({
    /** The language to write in; one the company doesn't offer gets its main one. */
    language: z.string(),
    /** What people will be able to do. */
    words: z.string().trim().min(1).max(MAX_COURSE_WORDS),
  }),
]);

export type TeamCourseAsk = z.input<typeof askSchema>;

async function pickLanguage({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}): Promise<string> {
  const { languages } = foundRow(
    await db.query.brandSites.findFirst({
      columns: { languages: true },
      where: { organizationId },
    }),
  );

  return pickSiteLanguage({ language, languages });
}

/**
 * Has a course written for the company's team alone, from what the company published and its private
 * documents. The company pays, so a full limit refuses it. Asking again while it's being written, or
 * once it is, finds the same course.
 */
export async function requestTeamCourse({
  ask,
  organizationId: asked,
}: {
  ask: unknown;
  organizationId?: string;
}): Promise<
  | BrandRefusal
  | { courseId: string; status: "ready" }
  | { status: "invalid" | "limitReached" | "subscriptionNeeded" }
> {
  const editor = await getBrandEditor({ organizationId: asked, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = askSchema.safeParse(ask);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { organizationId, userId } = editor;

  if (await isCompanyFull(organizationId)) {
    return { status: "limitReached" };
  }

  const courseId =
    "courseId" in parsed.data
      ? await oweTeamCourse({ courseId: parsed.data.courseId, organizationId, userId })
      : await createTeamCourse({
          language: await pickLanguage({ language: parsed.data.language, organizationId }),
          organizationId,
          title: capitalizeFirst(parsed.data.words),
          userId,
        });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return courseId ? { courseId, status: "ready" } : { status: "notFound" };
}
