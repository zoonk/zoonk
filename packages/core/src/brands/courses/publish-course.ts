import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { findDraft } from "../lesson-drafts/_utils/find-draft";
import { publishLessonDraft } from "../lesson-drafts/publish-lesson-draft";
import { findCourseGap } from "./_utils/course-gap";
import { listOutlineLessons } from "./_utils/outline-lessons";
import { readLessonStates } from "./_utils/read-lesson-states";
import { isReadyLesson } from "./lesson-state";

const MAX_REQUEST_KEY = 60;

const inputSchema = z.strictObject({
  courseId: uuidSchema(),
  /** When each draft was saved, as whoever pressed saw it, so nothing goes live that they haven't. */
  drafts: z.record(uuidSchema(), z.iso.datetime()),
  requestKey: z.string().min(1).max(MAX_REQUEST_KEY),
});

export type PublishCourseInput = z.input<typeof inputSchema>;

export type PublishCourseAnswer =
  | PublishAnswer
  /** `lessonId` is the first lesson that isn't ready, or null when the course has too few or no cover. */
  | { lessonId: string | null; status: "notReady" };

type Place = { courseId: string; organizationId: string };

/** The first lesson nobody can publish yet, in the course's order. */
async function findUnready(place: Place): Promise<{ lessonId: string } | null> {
  const lessons = await listOutlineLessons(place);

  const states = await readLessonStates({
    lessonIds: lessons.map(({ id }) => id),
    organizationId: place.organizationId,
  });

  const unready = lessons.find(({ id }) => {
    const state = states.get(id);
    return !state || !isReadyLesson(state);
  });

  return unready ? { lessonId: unready.id } : null;
}

/** Each draft of a lesson nobody opens yet goes into its lesson, which nobody finds until the course is there. */
async function writeDrafts({
  drafts,
  ...place
}: Place & { drafts: Record<string, string> }): Promise<PublishAnswer | null> {
  const { organizationId } = place;
  const lessons = await listOutlineLessons(place);
  const lessonIds = lessons.map(({ id }) => id);
  const states = await readLessonStates({ lessonIds, organizationId });

  for (const id of lessonIds) {
    // oxlint-disable-next-line no-await-in-loop -- Each lesson's pictures are cut and copied as it's written.
    const saved = states.get(id)?.status === "draft" && (await findDraft({ id, organizationId }));

    if (saved) {
      if (drafts[id] !== saved.updatedAt.toISOString()) {
        return { status: "changed" };
      }

      // oxlint-disable-next-line no-await-in-loop -- As above.
      const answer = await publishLessonDraft({
        input: { draft: saved.draft, id },
        organizationId,
      });

      if (answer.status !== "published") {
        return answer;
      }
    }
  }

  return null;
}

const findCourse = ({ courseId, organizationId }: Place) =>
  db.query.academyCourses.findFirst({
    where: { course: { archivedAt: { isNull: true }, organizationId }, courseId },
  });

/** Gives a course its place on the page. Two people can press at once, and one press is enough. */
async function goLive({
  requestKey,
  ...place
}: Place & { requestKey: string }): Promise<PublishAnswer> {
  const answer = toPublishAnswer(
    await publishBrandChanges({
      input: {
        fixes: [{ changes: [{ id: place.courseId, model: "AcademyCourse", publish: true }] }],
        requestKey,
      },
      organizationId: place.organizationId,
    }),
  );

  if (answer.status === "published") {
    return answer;
  }

  const now = await findCourse(place);
  return now && now.position !== null ? { status: "published" } : answer;
}

/**
 * Puts a course on the page whole: its drafts become its lessons, and then it gets its place, which
 * is what its undo takes away. One that stops on the way has shown nobody anything, and the same
 * press goes on from there.
 */
export async function publishCourse({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<BrandRefusal | PublishCourseAnswer> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { courseId, drafts, requestKey } = parsed.data;
  const place = { courseId, organizationId: actor.organizationId };
  const course = await findCourse(place);

  if (!course) {
    return { status: "notFound" };
  }

  // A colleague's press got there first.
  if (course.position !== null) {
    return { status: "published" };
  }

  const unready = await findUnready(place);

  if (unready) {
    return { ...unready, status: "notReady" };
  }

  // A translation stands under the cover of the one it says again.
  if (!course.icon && !course.originalId) {
    return { lessonId: null, status: "notReady" };
  }

  const stopped = await writeDrafts({ ...place, drafts });

  if (stopped) {
    return stopped;
  }

  const gap = await findCourseGap(db, courseId);
  return gap ? { lessonId: gap.lessonId, status: "notReady" } : goLive({ ...place, requestKey });
}
