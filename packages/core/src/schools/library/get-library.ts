import "server-only";
import { type WrittenLesson, listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type ItemWait, getItemWait, hasLessonsToCome } from "../content/get-item-wait";
import { type Teaching, type TeachingTrack } from "../teaching/list-teaching";
import {
  type Suggestion,
  findFreeTime,
  getTeachingLanguage,
  listSuggestions,
} from "../teaching/teaching-days";
import { canWriteFor } from "../work/old-enough";
import { listItemLessons } from "./item-lessons";
import { listOwnLessons } from "./own-lessons";
import { type LibraryItem, type SharedPlan, listItemPlans, pickPlan } from "./shared-items";
import { askTeaching, listTrackItems, readLibraryItem } from "./teaching-tracks";

const DAYS_AHEAD = 21;

const AHEAD = { days: DAYS_AHEAD, kind: "ahead" } as const;

export type NextForClass = Suggestion & { track: TeachingTrack };

/** A lesson from a teacher's file, with a class of theirs that could have it. */
export type OwnLibraryLesson = {
  id: string;
  isWritten: boolean;
  title: string;
  track: TeachingTrack | null;
};

async function readOwnLessons({
  schoolId,
  tracks,
}: {
  schoolId: string;
  tracks: readonly TeachingTrack[];
}): Promise<OwnLibraryLesson[]> {
  const answer = await askSchool(listOwnLessons, { schoolId });
  const lessons = answer.status === "ready" ? answer.data.lessons : [];
  const written = await listWrittenLessons(lessons.map(({ id }) => id));
  const ready = new Set(written.map(({ id }) => id));

  return lessons.map(({ gradeKey, id, subjectKey, title }) => ({
    id,
    isWritten: ready.has(id),
    title,
    track:
      tracks.find((track) => track.subjectKey === subjectKey && track.gradeKey === gradeKey) ??
      null,
  }));
}

/** The classes a teacher may have lessons written for, from a file of their own. */
function listClassesToWriteFor({
  schools,
  tracks,
}: Pick<Teaching, "schools" | "tracks">): TeachingTrack[] {
  return schools[0]?.asksAi ? tracks.filter(({ age }) => age !== null && canWriteFor(age)) : [];
}

export async function getFileClasses({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const answer = await askTeaching({ range: { days: 0, kind: "ahead" }, schoolId });

  return answer.status === "ready"
    ? {
        data: {
          classes: listClassesToWriteFor(answer.data),
          languages: answer.data.schools[0]?.languages ?? [],
        },
        status: answer.status,
      }
    : answer;
}

/** What's next for each class of one school, in its curriculum's order. */
export async function getLibraryHome({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const answer = await askTeaching({ range: AHEAD, schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { tracks } = answer.data;

  const [own, next] = await Promise.all([
    readOwnLessons({ schoolId, tracks }),
    Promise.all(
      tracks.map(async (track): Promise<NextForClass[]> => {
        const [first] = listSuggestions({ items: await listTrackItems(track), track });
        return first ? [{ ...first, track }] : [];
      }),
    ),
  ]);

  return {
    data: {
      canBringFile: listClassesToWriteFor(answer.data).length > 0,
      next: next.flat(),
      own,
      teaches: tracks.length > 0,
    },
    status: answer.status,
  };
}

function followsItem(item: LibraryItem, track: TeachingTrack): boolean {
  return (
    track.curriculum === item.curriculum &&
    item.gradeKeys.includes(track.gradeKey) &&
    item.subjectKeys.includes(track.subjectKey)
  );
}

/** The class a teacher came from, or theirs that meets first. */
function pickTrack({
  classSubjectId,
  item,
  tracks,
}: {
  classSubjectId: string | undefined;
  item: LibraryItem;
  tracks: readonly TeachingTrack[];
}): { others: TeachingTrack[]; track: TeachingTrack | null } {
  const fits = tracks.filter((track) => followsItem(item, track));

  const soonest = fits.toSorted((a, b) =>
    (findFreeTime(a)?.day ?? "9999").localeCompare(findFreeTime(b)?.day ?? "9999"),
  );

  const track = fits.find((one) => one.classSubjectId === classSubjectId) ?? soonest[0] ?? null;
  return { others: fits.filter((one) => one !== track), track };
}

export type LibraryPage = {
  item: LibraryItem;
  lessons: WrittenLesson[];
  /** Some of its lessons aren't ready, and the ones here can be used meanwhile. */
  moreLessons: boolean;
  /** Another class of theirs that follows it too. */
  others: TeachingTrack[];
  plan: SharedPlan | null;
  /** The plan it already has in this class. */
  planned: TeachingTrack["planned"][number] | null;
  /** When the class would have it. */
  time: ReturnType<typeof findFreeTime>;
  track: TeachingTrack | null;
  /** Null when there's a class to give. */
  wait: ItemWait | null;
};

/** One official item: what it says, what's ready to teach it, and the class it would go to. */
export async function getLibraryPage({
  classSubjectId,
  itemId,
  schoolId: openedIn,
}: {
  classSubjectId?: string;
  itemId: string;
  /** The school on screen, for whoever didn't come from a class. */
  schoolId: string;
}): Promise<SchoolAnswer<LibraryPage>> {
  "use cache: private";

  const teaching = await askTeaching({ range: AHEAD });

  if (teaching.status !== "ready") {
    return teaching;
  }

  // Somebody with classes in two schools may come from the other one's.
  const { schools, tracks: all } = teaching.data;
  const asked = all.find((track) => track.classSubjectId === classSubjectId);
  const schoolId = asked?.schoolId ?? openedIn;
  const tracks = all.filter((track) => track.schoolId === schoolId);

  const [found, plans, shared, made] = await Promise.all([
    readLibraryItem({ itemId, schoolId }),
    listItemPlans(itemId),
    listItemLessons(itemId),
    askSchool(listOwnLessons, { schoolId }),
  ]);

  if (found.status !== "ready") {
    return found;
  }

  const item = found.data;
  const { others, track } = pickTrack({ classSubjectId, item, tracks });
  const school = schools.find(({ id }) => id === track?.schoolId);

  const language = getTeachingLanguage(school?.languages ?? [item.language]);
  const age = track?.age ?? null;
  const plan = pickPlan({ age, language, plans });

  const own = await listWrittenLessons(
    made.status === "ready"
      ? made.data.lessons.filter((lesson) => lesson.itemId === itemId).map(({ id }) => id)
      : [],
  );

  const isAsked = tracks
    .flatMap((one) => one.planned)
    .some(({ itemIds, planId }) => planId === null && itemIds.includes(itemId));

  const wait = plan
    ? null
    : await getItemWait({ age, isAsked, isShared: item.isShared, itemId, language, schoolId });

  // Somebody writing its class says the same.
  const saysMore = shared.length > 0 && wait?.kind !== "writing";

  return {
    data: {
      item,
      lessons: [...own, ...shared],
      moreLessons: saysMore && (await hasLessonsToCome({ age, itemId, language })),
      others,
      plan,
      planned:
        track?.planned.find(
          ({ itemIds, state }) => state === "planned" && itemIds.includes(itemId),
        ) ?? null,
      time: track && findFreeTime(track),
      track,
      wait,
    },
    status: "ready",
  };
}
