import "server-only";
import { askSchool, askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getTopicTitle } from "../curricula/topic-title";
import { type Teaching, type TeachingTrack, listTeaching } from "../teaching/list-teaching";
import { type LibraryItem, type ListedItem } from "./library-contract";
import { type SearchedItem, listOwnItem, listOwnItems } from "./list-own-items";
import { listOwnLessons } from "./own-lessons";
import { getSharedItem, listGradeItems } from "./shared-items";
import { pictureOwnTopics } from "./topic-pictures";

/** A school's own curriculum, in the shape a list of everyone's has. Nobody has written from one. */
function pickOwnItems({
  items,
  track: { curriculum, gradeKey, subjectKey },
}: {
  items: readonly SearchedItem[];
  track: TeachingTrack;
}): (Omit<ListedItem, "picture"> & { picture: string | null })[] {
  return items
    .filter(
      (item) =>
        item.teachable &&
        item.curriculum === curriculum &&
        item.grades.includes(gradeKey) &&
        item.subjects.includes(subjectKey),
    )
    .map(({ code, id, picture, shortTitle, text }) => ({
      code,
      credit: null,
      id,
      isWriting: false,
      isWritten: false,
      picture,
      skillIds: [],
      title: getTopicTitle({ code, hidesText: false, shortTitle, text }),
    }));
}

export async function readOwnItems(schoolId: string): Promise<SearchedItem[]> {
  const answer = await askSchool(listOwnItems, { schoolId });
  return answer.status === "ready" ? answer.data.items : [];
}

export function followsItem(item: LibraryItem, track: TeachingTrack): boolean {
  return (
    item.isOffered &&
    track.curriculum === item.curriculum &&
    item.gradeKeys.includes(track.gradeKey) &&
    item.subjectKeys.includes(track.subjectKey)
  );
}

/** What somebody teaches at one school with our library. It isn't there without our lessons. */
export async function readTeachingWithLessons(schoolId: string): Promise<SchoolAnswer<Teaching>> {
  const [answer, own] = await Promise.all([
    askSchool(listTeaching, { range: { days: 0, kind: "ahead" }, schoolId }),
    askSchool(listOwnLessons, { schoolId }),
  ]);

  if (own.status !== "ready") {
    return own;
  }

  return answer;
}

/** The classes somebody plans for there, each grade of one on its own. */
export async function readTracks(schoolId: string): Promise<SchoolAnswer<TeachingTrack[]>> {
  const answer = await readTeachingWithLessons(schoolId);
  return answer.status === "ready" ? { data: answer.data.tracks, status: "ready" } : answer;
}

/** What a class's curriculum asks of it, in order. */
export async function listTrackItems(track: TeachingTrack): Promise<ListedItem[]> {
  const { curriculum, gradeKey, schoolId, subjectKey } = track;

  if (!curriculum) {
    return [];
  }

  const shared = await listGradeItems({ curriculum, gradeKey, subjectKey });

  return shared.length > 0
    ? shared
    : pictureOwnTopics(pickOwnItems({ items: await readOwnItems(schoolId), track }));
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

  if (shared) {
    return { data: shared, status: "ready" };
  }

  const { item, picture } = answer.data;
  const [own] = await pictureOwnTopics(item ? [{ ...item, picture }] : []);
  return own ? { data: own, status: "ready" } : { status: "notFound" };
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
function findFollowed({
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
