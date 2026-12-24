import "server-only";
import { type z } from "zod";
import { askSchool, askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { nameCourses } from "../classes/name-courses";
import { type Teaching, type TeachingTrack, listTeaching } from "../teaching/list-teaching";
import { type SearchedItem, listOwnItem, listOwnItems } from "./list-own-items";
import { type LibraryItem, type ListedItem, getSharedItem, listGradeItems } from "./shared-items";

/** What someone teaches, with every subject by its name. */
export async function askTeaching(
  input: z.input<typeof listTeaching.input>,
): Promise<SchoolAnswer<Teaching>> {
  const answer = await askSchool(listTeaching, input);

  if (answer.status !== "ready") {
    return answer;
  }

  const { tracks, ...teaching } = answer.data;

  const named = await nameCourses(
    tracks.map(({ classSubjectId, subjectKey, subjectName }) => ({
      classSubjectId,
      key: subjectKey,
      name: subjectName,
    })),
  );

  return {
    data: {
      ...teaching,
      tracks: tracks.map((track, index) => ({
        ...track,
        subjectName: named[index]?.name ?? track.subjectName,
      })),
    },
    status: "ready",
  };
}

/** A school's own curriculum, in the shape a list of everyone's has. Nobody has written from one. */
function pickOwnItems({
  items,
  track: { curriculum, gradeKey, subjectKey },
}: {
  items: readonly SearchedItem[];
  track: TeachingTrack;
}): ListedItem[] {
  return items
    .filter(
      (item) =>
        item.teachable &&
        item.curriculum === curriculum &&
        item.grades.includes(gradeKey) &&
        item.subjects.includes(subjectKey),
    )
    .map(({ code, id, shortTitle, text }) => ({
      code,
      id,
      isWritten: false,
      skillIds: [],
      title: shortTitle ?? text,
    }));
}

export async function readOwnItems(schoolId: string): Promise<SearchedItem[]> {
  const answer = await askSchool(listOwnItems, { schoolId });
  return answer.status === "ready" ? answer.data.items : [];
}

/** What a class's curriculum asks of it, in order. */
export async function listTrackItems(track: TeachingTrack): Promise<ListedItem[]> {
  const { curriculum, gradeKey, schoolId, subjectKey } = track;

  if (!curriculum) {
    return [];
  }

  const shared = await listGradeItems({ curriculum, gradeKey, subjectKey });
  return shared.length > 0 ? shared : pickOwnItems({ items: await readOwnItems(schoolId), track });
}

export async function readLibraryItem({
  itemId,
  schoolId,
}: {
  itemId: string;
  schoolId: string;
}): Promise<SchoolAnswer<LibraryItem>> {
  const [shared, answer] = await Promise.all([
    getSharedItem(itemId),
    askSchool(listOwnItem, { itemId, schoolId }),
  ]);

  // What's official is everyone's, and still only someone who teaches at a school opens this page.
  if (answer.status !== "ready") {
    return answer;
  }

  const item = shared ?? answer.data.item;
  return item ? { data: item, status: "ready" } : { status: "notFound" };
}

/** The same for an action, about one class of theirs. */
export async function readTrackNow({
  classSubjectId,
  gradeKey,
}: {
  classSubjectId: string;
  gradeKey: string;
}): Promise<TeachingTrack | null> {
  const answer = await askSchoolNow(listTeaching, { range: { days: 0, kind: "ahead" } });

  return answer.status === "ready"
    ? (findFollowed({ classSubjectId, gradeKey, tracks: answer.data.tracks }) ?? null)
    : null;
}

/** One grade of one subject somebody teaches. */
export function findFollowed({
  classSubjectId,
  gradeKey,
  tracks,
}: {
  classSubjectId: string;
  gradeKey: string;
  tracks: readonly TeachingTrack[];
}): TeachingTrack | undefined {
  return tracks.find(
    (track) => track.classSubjectId === classSubjectId && track.gradeKey === gradeKey,
  );
}
