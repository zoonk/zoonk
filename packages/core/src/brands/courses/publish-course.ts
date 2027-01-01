import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { findDraft } from "../lesson-drafts/_utils/find-draft";
import { publishLessonDraft } from "../lesson-drafts/publish-lesson-draft";
import { findCourseGap } from "./_utils/course-gap";
import { listOutlineLessons } from "./_utils/outline-lessons";
import { readCoursePress } from "./_utils/read-course-press";
import { readLessonStates } from "./_utils/read-lesson-states";
import { isReadyLesson } from "./lesson-state";

const MAX_REQUEST_KEY = 60;

const inputSchema = z.strictObject({
  courseId: uuidSchema(),
  /** When each draft was saved, as whoever pressed saw it, so nothing goes live that they haven't. */
  drafts: z.record(uuidSchema(), z.iso.datetime()),
  /** The lessons they saw, in order. */
  lessonIds: z.array(uuidSchema()),
  requestKey: z.string().min(1).max(MAX_REQUEST_KEY),
});

export type PublishCourseInput = z.input<typeof inputSchema>;

export type PublishCourseAnswer =
  | PublishAnswer
  /** `lessonId` is the first lesson that isn't ready, or null when the course has too few. */
  | { lessonId: string | null; status: "notReady" };

type Place = { courseId: string; organizationId: string };

/** The first lesson nobody can publish yet, in the course's order. */
async function findUnready({
  lessonIds,
  organizationId,
}: {
  lessonIds: readonly string[];
  organizationId: string;
}): Promise<{ lessonId: string } | null> {
  const states = await readLessonStates({ lessonIds, organizationId });

  const lessonId = lessonIds.find((id) => {
    const state = states.get(id);
    return !state || !isReadyLesson(state);
  });

  return lessonId ? { lessonId } : null;
}

/** Each draft of a lesson nobody opens yet goes into its lesson, which nobody finds until the course is there. */
async function writeDrafts({
  drafts,
  lessonIds,
  organizationId,
}: {
  drafts: Record<string, string>;
  lessonIds: readonly string[];
  organizationId: string;
}): Promise<PublishAnswer | null> {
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
  const read = await readCoursePress({ asked, input, schema: inputSchema });

  if (read.status !== "ready") {
    return read;
  }

  const { drafts, lessonIds: seen, requestKey, ...place } = read.press;
  const { organizationId } = place;
  const course = await findCourse(place);

  if (!course) {
    return { status: "notFound" };
  }

  // A colleague's press got there first.
  if (course.position !== null) {
    return { status: "published" };
  }

  const lessonIds = (await listOutlineLessons(place)).map(({ id }) => id);
  const unready = await findUnready({ lessonIds, organizationId });

  if (unready) {
    return { ...unready, status: "notReady" };
  }

  // One a colleague added can be a lesson the page hides, which nobody pressed to show.
  if (lessonIds.join(",") !== seen.join(",")) {
    return { status: "changed" };
  }

  const stopped = await writeDrafts({ drafts, lessonIds, organizationId });

  if (stopped) {
    return stopped;
  }

  const gap = await findCourseGap(db, place.courseId);
  return gap ? { lessonId: gap.lessonId, status: "notReady" } : goLive({ ...place, requestKey });
}
