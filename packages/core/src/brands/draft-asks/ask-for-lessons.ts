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

/** Lessons of the course nobody wrote, nobody is writing, and that have pages to be written from. */
async function listUnwritten(
  client: TransactionClient,
  {
    courseId,
    lessonIds,
    organizationId,
  }: { courseId: string; lessonIds: readonly string[]; organizationId: string },
): Promise<string[]> {
  const [lessons, drafts, asks] = await Promise.all([
    client.query.lessons.findMany({
      columns: { id: true },
      where: {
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
        sources: true,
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
  const open = new Set(lessons.map(({ id }) => id).filter((id) => !taken.has(id)));
  return [...new Set(lessonIds)].filter((id) => open.has(id));
}

type LessonAdmission = Admission | { status: "taken" };

/** On its own, so a course of forty never holds the team's lock for long. */
function askForLesson({
  courseId,
  lessonId,
  organizationId,
  userId,
}: { courseId: string; lessonId: string } & BrandActor): Promise<LessonAdmission> {
  return withTeamLocked(organizationId, async (tx) => {
    const isOpen = await listUnwritten(tx, { courseId, lessonIds: [lessonId], organizationId });

    // Someone else pressed first.
    if (isOpen.length === 0) {
      return { status: "taken" };
    }

    const id = crypto.randomUUID();
    const input: DraftAskInput = { kind: "lesson", lessonId };
    const admission = await admitAsk(tx, { askId: id, kind: "lesson", organizationId });

    if (admission.status !== "admitted") {
      return admission;
    }

    await tx
      .insert(tables.brandDraftAsks)
      .values({ askedById: userId, id, input, kind: "lesson", lessonId, organizationId });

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
  { courseId, lessonIds }: { courseId: string; lessonIds: readonly string[] },
): Promise<Pick<Extract<AskForLessonsAnswer, { asked: number }>, "asked" | "stopped">> {
  let asked = 0;

  for (const lessonId of lessonIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each takes what the bill still has room for.
    const { status } = await askForLesson({ ...actor, courseId, lessonId });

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

  const lessonIds = await listUnwritten(db, { ...data, organizationId });
  const answer = await askInOrder(actor, { courseId: data.courseId, lessonIds });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { ...answer, status: "asked" };
}
