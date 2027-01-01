import { z } from "zod";
import { type CourseLesson, type CourseUnit } from "../../library/courses/load-course-lessons";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type DayItem, dayItemSchema } from "./day-contract";

/** Enough to see where it goes. The rest of the year isn't news yet. */
export const MOST_AHEAD = 3;

const lessonStateSchema = z.enum(["ahead", "done", "next", "open"]);
export type LessonState = z.output<typeof lessonStateSchema>;

const subjectLessonSchema = z
  .object({
    /** Null for one they haven't reached. */
    item: dayItemSchema.nullable(),
    key: z.string(),
    picture: lessonIconSchema,
    state: lessonStateSchema,
    title: z.string(),
  })
  .meta({ id: "SubjectLesson" });

export const subjectTopicSchema = z
  .object({
    /** How many of its lessons they did. */
    done: z.int(),
    id: z.string(),
    lessons: z.array(subjectLessonSchema),
    /** Its first lesson's. */
    picture: lessonIconSchema,
    /** `now` is the one they're on, and what's `ahead` can't be opened. */
    place: z.enum(["ahead", "earlier", "now"]),
    title: z.string(),
  })
  .meta({ id: "SubjectTopic" });
export type SubjectTopic = z.output<typeof subjectTopicSchema>;

/**
 * A course by what a student is likely to look for: the topic they're on, a few of those after it, and the ones they
 * had, newest first. One they were moved past without a lesson of it isn't there.
 */
export function planTopics({
  getState,
  lessonOn,
  toItem,
  units,
}: {
  getState: (lessonId: string) => LessonState;
  /** The lesson they're on, which may not be written yet. */
  lessonOn: string | null;
  toItem: (lesson: CourseLesson) => DayItem;
  units: readonly CourseUnit[];
}): SubjectTopic[] {
  const topics = units.map(({ id, lessons, title }) => {
    const shown = lessons.map((lesson) => {
      const state = getState(lesson.id);

      return {
        item: state === "ahead" ? null : toItem(lesson),
        key: lesson.id,
        picture: lesson.picture,
        state,
        title: lesson.title,
      };
    });

    return {
      done: shown.filter(({ state }) => state === "done").length,
      id,
      lessons: shown,
      picture: shown.find(({ picture }) => picture)?.picture ?? null,
      title,
    };
  });

  const isReached = ({ lessons }: (typeof topics)[number]) =>
    lessons.some(({ state }) => state !== "ahead");

  const nowAt = topics.findIndex(({ lessons }) => lessons.some(({ key }) => key === lessonOn));
  const last = nowAt === -1 ? topics.findLastIndex((topic) => isReached(topic)) : nowAt;

  return [
    ...topics.filter((_, at) => at === nowAt).map((topic) => ({ ...topic, place: "now" as const })),
    ...topics
      .filter((topic, at) => at > last && !isReached(topic))
      .slice(0, MOST_AHEAD)
      .map((topic) => ({ ...topic, place: "ahead" as const })),
    ...topics
      .filter((topic, at) => at !== nowAt && isReached(topic))
      .toReversed()
      .map((topic) => ({ ...topic, place: "earlier" as const })),
  ];
}
