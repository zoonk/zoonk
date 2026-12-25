import "server-only";
import {
  type GenerationStatus,
  type LibraryVisibility,
  type TransactionClient,
  asc,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { attachChapterToCourseInTransaction } from "../../library/chapters/attach-course-chapter";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { getPrivateReaderId, isPrivateScope } from "../../library/private-to";
import { LISTED_COURSE } from "../academy/listed-course";
import { toWrittenTarget } from "./_utils/academy-target";
import { type Asked, readAsked } from "./_utils/asked";
import { ANSWER_LEVEL, getAnswerChapterKey } from "./answer-chapter";
import { type AnswerTarget } from "./brand-request-contract";

function getChapterKey({ asked, target }: { asked: Asked; target: AnswerTarget }): string {
  return scopeIdentityKey({ key: getAnswerChapterKey(target), ownerId: getPrivateReaderId(asked) });
}

export type AnswerCourse = {
  chapterId: string;
  courseId: string;
  /** The company wrote it, so all of its chapters are the answer, not one of ours. */
  isWhole?: boolean;
  status: GenerationStatus;
};

async function findWholeAnswer(
  client: TransactionClient,
  target: AnswerTarget,
): Promise<AnswerCourse | null> {
  const course =
    target.kind === "problem"
      ? await client.query.courses.findFirst({
          where: {
            // One the company took off its page starts nothing new, by whichever way in.
            OR: [{ academyCourse: false }, { academyCourse: LISTED_COURSE }],
            brandProblems: { id: target.id },
            model: COMPANY_WRITER,
          },
          with: {
            courseChapters: { limit: 1, orderBy: (row) => [asc(row.level), asc(row.position)] },
          },
        })
      : null;

  const [first] = course?.courseChapters ?? [];

  return course && first
    ? { chapterId: first.chapterId, courseId: course.id, isWhole: true, status: "completed" }
    : null;
}

/** One that was written before the company put it on its page already has every lesson. */
async function findPlacedAnswer(
  client: TransactionClient,
  target: AnswerTarget,
): Promise<AnswerCourse | null> {
  const first =
    target.kind === "academy"
      ? await client.query.courseChapters.findFirst({
          orderBy: (row) => [asc(row.level), asc(row.position)],
          where: { course: { id: target.id, outlineStatus: "completed" } },
        })
      : null;

  return first
    ? { chapterId: first.chapterId, courseId: first.courseId, isWhole: true, status: "completed" }
    : null;
}

async function findAnswerCourse({
  asked,
  db: client,
  target,
}: {
  asked: Asked;
  db: TransactionClient;
  target: AnswerTarget;
}): Promise<AnswerCourse | null> {
  const whole = await findWholeAnswer(client, target);

  if (whole) {
    return whole;
  }

  const identityKey = getChapterKey({ asked, target });

  const chapter = await client.query.chapters.findFirst({
    columns: { homeCourseId: true, id: true, outlineStatus: true },
    where: { identityKey, language: asked.language },
  });

  return chapter?.homeCourseId
    ? { chapterId: chapter.id, courseId: chapter.homeCourseId, status: chapter.outlineStatus }
    : findPlacedAnswer(client, target);
}

/** The course as it is now, for a read that makes nothing. */
export async function readAnswerCourse(answers: AnswerTarget): Promise<AnswerCourse | null> {
  const target = await toWrittenTarget(answers);
  const asked = await readAsked(target);
  return asked && findAnswerCourse({ asked, db, target });
}

/** What a company made by hand or a private answer names as its writer is the answer that fills it. */
const NOT_WRITTEN = { model: "none", promptVersion: "none", runId: "none" };

function toWriter({ provenance }: Asked) {
  return toProvenanceData(provenance ?? { ...NOT_WRITTEN, generatedAt: new Date() });
}

function toVisibility(asked: Asked): LibraryVisibility {
  return isPrivateScope(asked) ? "private" : "public";
}

async function createCourse({
  asked,
  target,
  tx,
}: {
  asked: Asked;
  target: AnswerTarget;
  tx: TransactionClient;
}): Promise<string> {
  const { language, need, organizationId, ownerId } = asked;
  const home = ownerId ? { userId: ownerId } : { organizationId };

  const course = foundRow(
    await tx
      .insert(tables.courses)
      .values({
        ...home,
        ...toWriter(asked),
        id: target.kind === "team" ? target.id : undefined,
        isPublished: false,
        language,
        normalizedTitle: normalizeString(need.title),
        outlineStatus: "pending",
        slug: await getAvailableCourseSlug(tx, { home, language, title: need.title }),
        title: need.title,
        visibility: toVisibility(asked),
      })
      .returning(),
  );

  if (target.kind === "problem") {
    foundRow(
      await tx
        .update(tables.brandProblems)
        .set({ courseId: course.id })
        .where(eq(tables.brandProblems.id, target.id))
        .returning({ id: tables.brandProblems.id }),
    );
  }

  return course.id;
}

/** The empty chapter the answer's lessons go in, with its course unless the page has it already. */
export async function createAnswerCourse({
  asked,
  target,
  tx,
}: {
  asked: Asked;
  target: AnswerTarget;
  tx: TransactionClient;
}): Promise<AnswerCourse> {
  const { language, need, organizationId, ownerId } = asked;

  const courseId =
    target.kind === "academy" ? target.id : await createCourse({ asked, target, tx });

  const chapter = foundRow(
    await tx
      .insert(tables.chapters)
      .values({
        ...toWriter(asked),
        description: need.summary,
        homeCourseId: courseId,
        identityKey: getChapterKey({ asked, target }),
        language,
        level: ANSWER_LEVEL,
        normalizedTitle: normalizeString(need.title),
        objectives: [],
        organizationId: ownerId ? null : organizationId,
        ownerId,
        slug: toSlug(need.title) || "chapter",
        title: need.title,
        visibility: toVisibility(asked),
      })
      .returning(),
  );

  await attachChapterToCourseInTransaction(tx, {
    chapterId: chapter.id,
    courseId,
    level: ANSWER_LEVEL,
    position: 0,
  });

  return { chapterId: chapter.id, courseId, status: chapter.outlineStatus };
}

/**
 * The course that answers a problem, made empty the first time anyone needs it, so a plan can start
 * on it while its lessons are still being named. Null when there's nothing to answer.
 */
export async function ensureAnswerCourse(answers: AnswerTarget): Promise<AnswerCourse | null> {
  const target = await toWrittenTarget(answers);
  const asked = await readAsked(target);

  if (!asked) {
    return null;
  }

  // The lock is the whole company's, so only whoever comes first waits for it.
  const made = await findAnswerCourse({ asked, db, target });

  if (made) {
    return made;
  }

  return db.transaction(async (tx) => {
    await lockCourseHome({ homeId: asked.ownerId ?? asked.organizationId, transaction: tx });
    const existing = await findAnswerCourse({ asked, db: tx, target });

    return existing ?? createAnswerCourse({ asked, target, tx });
  });
}
