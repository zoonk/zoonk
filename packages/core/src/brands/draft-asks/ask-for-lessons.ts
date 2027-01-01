import "server-only";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type BrandActor, type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { withTeamLocked } from "../team/lock-team";
import { type Admission, admitAsk } from "./_utils/admit-ask";
import { type DraftAskInput } from "./contract";

/** As many as the longest course a suggestion makes. */
const MOST_LESSONS = 160;

const askSchema = z.strictObject({
  courseId: uuidSchema(),
  lessonIds: z.array(uuidSchema()).min(1).max(MOST_LESSONS),
});

export type AskForLessonsAnswer =
  | BrandRefusal
  /** `asked` counts the lessons this press started. `stopped` is why the rest didn't. */
  | {
      asked: number;
      status: "asked";
      stopped: Exclude<Admission, { status: "admitted" }>["status"] | null;
    }
  | { status: "invalid" };

/** `originalId` is the lesson it says again, in a course in another language. */
type Unwritten = { id: string; language: string; originalId: string | null };

/**
 * Lessons of the course nobody wrote and nobody is writing, with something to be written from: pages
 * the company gave, or the same lesson in the page's main language.
 */
async function listUnwritten(
  client: TransactionClient,
  {
    courseId,
    lessonIds,
    organizationId,
  }: { courseId: string; lessonIds: readonly string[]; organizationId: string },
): Promise<Unwritten[]> {
  const [lessons, drafts, asks] = await Promise.all([
    client.query.lessons.findMany({
      columns: { id: true, language: true, originalId: true },
      where: {
        OR: [{ sources: true }, { original: { contentStatus: "completed" } }],
        chapters: {
          chapter: {
            courses: {
              course: {
                academyCourse: true,
                archivedAt: { isNull: true },
                id: courseId,
                organizationId,
              },
            },
          },
        },
        contentStatus: "pending",
        id: { in: [...lessonIds] },
      },
    }),
    client.query.brandLessonDrafts.findMany({
      columns: { lessonId: true },
      where: { lessonId: { in: [...lessonIds] }, organizationId },
    }),
    client.query.brandDraftAsks.findMany({
      columns: { lessonId: true },
      where: { lessonId: { in: [...lessonIds] }, state: "reading" },
    }),
  ]);

  const taken = new Set([...drafts, ...asks].map(({ lessonId }) => lessonId));
  const open = new Map(lessons.map((lesson) => [lesson.id, lesson]));

  return [...new Set(lessonIds)].flatMap((id) => {
    const lesson = open.get(id);
    return lesson && !taken.has(id) ? [lesson] : [];
  });
}

/** The first lesson of a press in another language takes the course's own words along. */
function toInput(
  { id: lessonId, language, originalId }: Unwritten,
  courseId: string | undefined,
): DraftAskInput {
  return originalId
    ? { ...(courseId && { courseId }), kind: "language", language, lessonId: originalId }
    : { kind: "lesson", lessonId };
}

type LessonAdmission = Admission | { status: "taken" };

/** On its own, so a course of forty never holds the team's lock for long. */
function askForLesson({
  courseId,
  isFirst,
  lessonId,
  organizationId,
  userId,
}: {
  courseId: string;
  isFirst: boolean;
  lessonId: string;
} & BrandActor): Promise<LessonAdmission> {
  return withTeamLocked(organizationId, async (tx) => {
    const [lesson] = await listUnwritten(tx, { courseId, lessonIds: [lessonId], organizationId });

    // Someone else pressed first.
    if (!lesson) {
      return { status: "taken" };
    }

    const id = crypto.randomUUID();
    const input = toInput(lesson, isFirst ? courseId : undefined);

    const admission = await admitAsk(tx, {
      askId: id,
      kind: input.kind,
      needsPlan: true,
      organizationId,
    });

    if (admission.status !== "admitted") {
      return admission;
    }

    await tx
      .insert(tables.brandDraftAsks)
      .values({ askedById: userId, id, input, kind: input.kind, lessonId, organizationId });

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { askId: id }, kind: "draftCompanyLesson" }],
      userId,
    });

    return admission;
  });
}

/** Stops at the first lesson with no room, since the next has none either. */
async function askInOrder(
  actor: BrandActor,
  { courseId, lessons }: { courseId: string; lessons: readonly Unwritten[] },
): Promise<Pick<Extract<AskForLessonsAnswer, { asked: number }>, "asked" | "stopped">> {
  let asked = 0;

  for (const { id: lessonId } of lessons) {
    // oxlint-disable-next-line no-await-in-loop -- Each takes what the bill still has room for.
    const { status } = await askForLesson({ ...actor, courseId, isFirst: asked === 0, lessonId });

    if (status !== "admitted" && status !== "taken") {
      return { asked, stopped: status };
    }

    asked += status === "admitted" ? 1 : 0;
  }

  return { asked, stopped: null };
}

/**
 * Has our AI write lessons of a course that wait for it, each on its own, in the order the course has
 * them. A full limit stops at the first lesson with no room. Asking again starts only what's left.
 */
export async function askForLessons({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<AskForLessonsAnswer> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const { data } = askSchema.safeParse(input);

  if (!data) {
    return { status: "invalid" };
  }

  const lessons = await listUnwritten(db, { ...data, organizationId });
  const answer = await askInOrder(actor, { courseId: data.courseId, lessons });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { ...answer, status: "asked" };
}
