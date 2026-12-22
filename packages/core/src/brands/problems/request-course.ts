import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { type BrandActor, type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { isCompanyFull } from "../billing/full-bills";
import { findAnsweringProblemId } from "./_utils/merged-problems";
import { ensureAnswerCourse } from "./answer-course";
import { MAX_COURSE_WORDS } from "./brand-request-contract";

const askSchema = z.union([
  z.strictObject({ problemId: uuidSchema() }),
  z.strictObject({
    /** The language to write in; one the company doesn't offer gets its main one. */
    language: z.string(),
    /** What people will be able to do. */
    words: z.string().trim().min(1).max(MAX_COURSE_WORDS),
  }),
]);

export type CourseAsk = z.infer<typeof askSchema>;

function capitalize(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What someone on the team typed is already the need in general words, so nothing has to read it. */
async function findOrCreateProblem(ask: CourseAsk, organizationId: string): Promise<string | null> {
  if ("problemId" in ask) {
    const problem = await prisma.brandProblem.findFirst({
      select: { id: true },
      where: { id: ask.problemId, organizationId },
    });

    return problem?.id ?? null;
  }

  const { languages } = await prisma.brandSite.findUniqueOrThrow({
    select: { languages: true },
    where: { organizationId },
  });

  const [main = "en"] = languages;
  const language = languages.includes(ask.language) ? ask.language : main;
  const title = capitalize(ask.words);
  const identityKey = getProblemIdentityKey(title);

  const problem = await prisma.brandProblem.upsert({
    create: { answerable: true, identityKey, language, organizationId, summary: title, title },
    select: { id: true },
    update: {},
    where: { organizationLanguageIdentity: { identityKey, language, organizationId } },
  });

  return problem.id;
}

async function owe({ problemId, userId }: { problemId: string } & Pick<BrandActor, "userId">) {
  await prisma.$transaction(async (tx) => {
    await tx.brandProblem.update({ data: { answerable: true }, where: { id: problemId } });

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { problemId }, kind: "answerBrandProblem" }],
      userId,
    });
  });
}

/**
 * Has the lessons that answer a problem written, for customers to study, whether they asked for it
 * or the team did. The company pays, so a full limit refuses it. Asking again while it's being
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
  const editor = await getBrandEditor({ organizationId, role: "member" });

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

  const askedId = await findOrCreateProblem(parsed.data, editor.organizationId);
  const problemId = askedId && (await findAnsweringProblemId(askedId));

  if (!problemId) {
    return { status: "notFound" };
  }

  await owe({ problemId, userId: editor.userId });
  const course = await ensureAnswerCourse({ id: problemId, kind: "problem" });
  return course ? { courseId: course.courseId, status: "ready" } : { status: "invalid" };
}
