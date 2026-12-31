import "server-only";
import { type z } from "zod";
import { toIdKey } from "../../library/_utils/shared-rows";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { listLessonPictures } from "../../library/lessons/list-lesson-pictures";
import { listOwnLessonStates } from "../content/own-lesson-work";
import { type TeachingTrack } from "../teaching/list-teaching";
import { type listOwnLessons, toLessonId } from "./own-lessons";
import { listItemNames } from "./shared-items";

/** What a teacher asked for from their file, with a class of theirs that could have it. */
export type OwnLibraryLesson = {
  id: string;
  /** False for one only their school sees. */
  isShared: boolean;
  /** The official item whose lessons they are, when it's no lesson by itself. */
  itemId: string | null;
  lessonId: string | null;
  /** Null until it's written. */
  picture: LessonIcon | null;
  /** `stopped`: it failed, and they can ask again. `needsPlan`: it's written once the school picks a plan. */
  state: "needsPlan" | "ready" | "stopped" | "writing";
  title: string;
  track: TeachingTrack | null;
};

export async function readOwnLessons({
  lessons,
  schoolId,
  tracks,
}: {
  lessons: z.output<typeof listOwnLessons.output>["lessons"];
  schoolId: string;
  tracks: readonly TeachingTrack[];
}): Promise<OwnLibraryLesson[]> {
  const lessonIds = toIdKey(lessons.map((lesson) => toLessonId(lesson)));

  const [states, pictures, topics] = await Promise.all([
    listOwnLessonStates({ lessons, schoolId }),
    listLessonPictures(lessonIds),
    listItemNames(toIdKey(lessons.map(({ itemId }) => itemId))),
  ]);

  return lessons.map(({ gradeKey, id, isShared, itemId, lessonId, subjectKey, title }) => ({
    id,
    isShared,
    itemId,
    lessonId: toLessonId({ id, isShared, lessonId }),
    picture:
      pictures.get(toLessonId({ id, isShared, lessonId }) ?? "") ??
      topics.find((topic) => topic.id === itemId)?.picture ??
      null,
    state: states.get(id) ?? "stopped",
    title,
    track:
      tracks.find((track) => track.subjectKey === subjectKey && track.gradeKey === gradeKey) ??
      null,
  }));
}
