import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { brandTeamTag, siteTag } from "../../cache/tags";
import { type CompanyCaller } from "../../companies/company-caller";
import { getCompanyEditor } from "../../companies/get-company-editor";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { type BrandRefusal } from "../_utils/brand-actor";
import { isCompanyFull } from "../billing/full-bills";
import { createTeamCourse, oweTeamCourse, oweWriting } from "../courses/create-team-course";
import { findAnsweringProblemId } from "./_utils/merged-problems";
import { ensureAnswerCourse } from "./answer-course";
import { MAX_COURSE_WORDS } from "./brand-request-contract";

const askSchema = z.union([
  z.strictObject({ problemId: uuidSchema() }),
  /** One of the team's own, asked for again once its writing failed. */
  z.strictObject({ courseId: uuidSchema() }),
  z.strictObject({
    /** The language to write in; one the company doesn't offer gets its main one. */
    language: z.string(),
    /** Only the company's people study it, and its private documents are read for it. */
    teamOnly: z.boolean().default(false),
    /** What people will be able to do. */
    words: z.string().trim().min(1).max(MAX_COURSE_WORDS),
  }),
]);

export type CourseAsk = z.input<typeof askSchema>;

type Ask = z.output<typeof askSchema>;
type WordedAsk = Extract<Ask, { words: string }>;

function capitalize(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}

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

  const [main = "en"] = languages;
  return languages.includes(language) ? language : main;
}

/** What someone on the team typed is already the need in general words, so nothing has to read it. */
async function findOrCreateProblem(
  ask: Extract<Ask, { problemId: string }> | WordedAsk,
  organizationId: string,
): Promise<string | null> {
  if ("problemId" in ask) {
    const problem = await db.query.brandProblems.findFirst({
      columns: { id: true },
      where: { id: ask.problemId, organizationId },
    });

    return problem?.id ?? null;
  }

  const language = await pickLanguage({ language: ask.language, organizationId });
  const title = capitalize(ask.words);
  const identityKey = getProblemIdentityKey(title);

  const [created] = await db
    .insert(tables.brandProblems)
    .values({ answerable: true, identityKey, language, organizationId, summary: title, title })
    .onConflictDoNothing({
      target: [
        tables.brandProblems.organizationId,
        tables.brandProblems.language,
        tables.brandProblems.identityKey,
      ],
    })
    .returning({ id: tables.brandProblems.id });

  const problem =
    created ??
    foundRow(
      await db.query.brandProblems.findFirst({
        columns: { id: true },
        where: { identityKey, language, organizationId },
      }),
    );

  return problem.id;
}

/** Null when the problem has nothing to answer. */
async function writeForCustomers({
  problemId,
  userId,
}: { problemId: string } & Pick<CompanyCaller, "userId">): Promise<string | null> {
  const { organizationId } = foundRow(
    await db
      .update(tables.brandProblems)
      .set({ answerable: true })
      .where(eq(tables.brandProblems.id, problemId))
      .returning(),
  );

  const course = await ensureAnswerCourse({ id: problemId, kind: "problem" });

  if (!course) {
    return null;
  }

  const { courseId } = course;
  await db.transaction((tx) => oweWriting(tx, { courseId, userId }));
  revalidateCourseContent([siteTag(organizationId)]);
  return courseId;
}

/** Null when the course asked for again isn't one of the company's. */
async function writeForTeam(
  ask: Extract<Ask, { courseId: string }> | WordedAsk,
  { organizationId, userId }: CompanyCaller,
): Promise<string | null> {
  if ("courseId" in ask) {
    return oweTeamCourse({ courseId: ask.courseId, organizationId, userId });
  }

  return createTeamCourse({
    language: await pickLanguage({ language: ask.language, organizationId }),
    organizationId,
    title: capitalize(ask.words),
    userId,
  });
}

/**
 * Has a course written: the lessons that answer a problem, for customers to study, whether they
 * asked for it or the team did, or one for the team alone. The company pays, so a full limit refuses it. Asking again while it's being
 * written, or once it is, finds the same course.
 */
export async function requestCourse({
  ask,
  organizationId,
}: {
  ask: unknown;
  organizationId?: string;
}): Promise<
  | BrandRefusal
  | { courseId: string; status: "ready" }
  | { status: "invalid" | "limitReached" | "subscriptionNeeded" }
> {
  const editor = await getCompanyEditor({ needsPlan: true, organizationId, role: "member" });

  if (editor.status !== "ready") {
    return editor;
  }

  const parsed = askSchema.safeParse(ask);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  if (await isCompanyFull(editor.organizationId)) {
    return { status: "limitReached" };
  }

  if ("courseId" in parsed.data || ("words" in parsed.data && parsed.data.teamOnly)) {
    const courseId = await writeForTeam(parsed.data, editor);
    revalidateCacheTags([brandTeamTag(editor.organizationId)]);
    return courseId ? { courseId, status: "ready" } : { status: "notFound" };
  }

  const askedId = await findOrCreateProblem(parsed.data, editor.organizationId);
  const problemId = askedId && (await findAnsweringProblemId(askedId));

  if (!problemId) {
    return { status: "notFound" };
  }

  const courseId = await writeForCustomers({ problemId, userId: editor.userId });
  return courseId ? { courseId, status: "ready" } : { status: "invalid" };
}
