import "server-only";
import { askSchool, askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getTopicTitle } from "../curricula/topic-title";
import { type Place } from "../places/find-place";
import { type Localized } from "../places/place-schema";
import { type Teaching, type TeachingTrack, listTeaching } from "../teaching/list-teaching";
import { type LibraryItem, type ListedItem } from "./library-contract";
import { type SearchedItem, listOwnItem, listOwnItems } from "./list-own-items";
import { listOwnLessons } from "./own-lessons";
import { getSharedItem, listGradeItems } from "./shared-items";
import { pictureOwnTopics } from "./topic-pictures";

/** One subject of a grade, by what it follows at a school. */
type Followed = Pick<TeachingTrack, "curriculum" | "gradeKey" | "schoolId" | "subjectKey">;

/** A school's own curriculum, in the shape a list of everyone's has. Nobody has written from one. */
function pickOwnItems({
  items,
  track: { curriculum, gradeKey, subjectKey },
}: {
  items: readonly SearchedItem[];
  track: Followed;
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
  "use cache: private";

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

/** A class can have a topic of another grade of its subject, and any of them without following a curriculum. */
export function canHaveItem(item: LibraryItem, track: TeachingTrack): boolean {
  return item.isOffered && item.subjectKeys.includes(track.subjectKey);
}

/** What somebody teaches at one school with our library. It isn't there without our lessons. */
export async function readTeachingWithLessons(schoolId: string): Promise<SchoolAnswer<Teaching>> {
  "use cache: private";

  const [answer, own] = await Promise.all([
    askSchool(listTeaching, { range: { days: 0, kind: "ahead" }, schoolId }),
    askSchool(listOwnLessons, { schoolId }),
  ]);

  if (own.status !== "ready") {
    return own;
  }

  return answer;
}

/** What a place and somebody's classes call each subject, the place's in its own order first. */
export function nameSubjects({
  place,
  tracks,
}: {
  place: Pick<Place, "subjects">;
  tracks: readonly TeachingTrack[];
}): Map<string, Localized> {
  return new Map([
    ...place.subjects.map(({ key, name }) => [key, name] as const),
    ...tracks.map((track) => [track.subjectKey, track.subjectName] as const),
  ]);
}

/** The classes somebody plans for there, each grade of one on its own. */
export async function readTracks(schoolId: string): Promise<SchoolAnswer<TeachingTrack[]>> {
  const answer = await readTeachingWithLessons(schoolId);
  return answer.status === "ready" ? { data: answer.data.tracks, status: "ready" } : answer;
}

/** What a class's curriculum asks of it, in order. */
export async function listTrackItems(track: Followed): Promise<ListedItem[]> {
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
  ask,
  itemId,
  schoolId,
}: {
  /** `askSchool` for a page, or `askSchoolNow` for an action, which has nowhere to keep it. */
  ask: typeof askSchool;
  itemId: string;
  schoolId: string;
}): Promise<SchoolAnswer<LibraryItem>> {
  const [shared, answer] = await Promise.all([
    getSharedItem(itemId),
    ask(listOwnItem, { itemId, schoolId }),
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

export function findItemSchool({
  classSubjectId,
  gradeKey,
  openedIn,
  teaching: { tracks: all },
}: {
  classSubjectId?: string;
  gradeKey?: string;
  openedIn: string;
  teaching: Teaching;
}) {
  const forSubject = all.filter((track) => track.classSubjectId === classSubjectId);
  const exact = forSubject.find((one) => gradeKey === undefined || one.gradeKey === gradeKey);

  if (classSubjectId && gradeKey !== undefined && !exact) {
    return null;
  }

  const schoolId = exact?.schoolId ?? openedIn;

  return {
    asked: (item: LibraryItem) =>
      gradeKey === undefined ? (forSubject.find((one) => followsItem(item, one)) ?? exact) : exact,
    schoolId,
    tracks: all.filter((track) => track.schoolId === schoolId),
  };
}
