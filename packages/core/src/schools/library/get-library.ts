import "server-only";
import { toIdKey } from "../../library/_utils/shared-rows";
import { listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getItemWait } from "../content/get-item-wait";
import {
  type ClassTime,
  type PlannedClass,
  type Teaching,
  type TeachingTrack,
  listTeaching,
} from "../teaching/list-teaching";
import {
  type NextItem,
  findFreeTime,
  getTeachingLanguage,
  listNextItems,
} from "../teaching/teaching-days";
import { listAskableSkills } from "../tests/question-bank";
import { canWriteFor } from "../work/old-enough";
import { listCovered } from "./exam-lists";
import { type FoundItem } from "./find-in-library";
import { listItemLessons } from "./item-lessons";
import {
  type ItemWait,
  type LibraryItem,
  type SharedPlan,
  type SharedTask,
  type WrittenLesson,
} from "./library-contract";
import { readMoreToCome } from "./more-to-come";
import { listOwnLessons, toLessonId } from "./own-lessons";
import { readOwnLessons } from "./own-library-lessons";
import { listItemPlans, listWrittenItems, pickPlan } from "./shared-items";
import { listItemTasks } from "./shared-tasks";
import {
  canHaveItem,
  followsItem,
  listTrackItems,
  readLibraryItem,
  readTeachingWithLessons,
} from "./teaching-tracks";

const DAYS_AHEAD = 21;

const AHEAD = { days: DAYS_AHEAD, kind: "ahead" } as const;

export type NextForClass = NextItem & { track: TeachingTrack };

/** The classes a teacher may have lessons written for, from a file of their own. */
function listClassesToWriteFor({
  schools,
  tracks,
}: Pick<Teaching, "schools" | "tracks">): TeachingTrack[] {
  return schools[0]?.writesFromFiles
    ? tracks.filter(({ age }) => age !== null && canWriteFor(age))
    : [];
}

export async function getFileClasses({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const answer = await readTeachingWithLessons(schoolId);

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

/** What's next for each class of one school, in its curriculum's order. It isn't there without our lessons. */
export async function getLibraryHome({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const [answer, made] = await Promise.all([
    askSchool(listTeaching, { range: AHEAD, schoolId }),
    askSchool(listOwnLessons, { schoolId }),
  ]);

  if (made.status !== "ready") {
    return made;
  }

  if (answer.status !== "ready") {
    return answer;
  }

  const { tracks } = answer.data;

  const [own, next] = await Promise.all([
    readOwnLessons({ lessons: made.data.lessons, schoolId, tracks }),
    Promise.all(
      tracks.map(async (track): Promise<NextForClass[]> => {
        const [first] = listNextItems({ items: await listTrackItems(track), track });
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

/**
 * The class a teacher came from, or theirs that meets first. A topic of a grade they don't teach goes to any class
 * they teach its subject to.
 */
function pickTrack({
  asked,
  item,
  tracks,
}: {
  asked: TeachingTrack | undefined;
  item: LibraryItem;
  tracks: readonly TeachingTrack[];
}): { others: TeachingTrack[]; track: TeachingTrack | null } {
  const inYear = tracks.filter(
    (track) => followsItem(item, track) || (track === asked && canHaveItem(item, track)),
  );

  const fits = inYear.length > 0 ? inYear : tracks.filter((track) => canHaveItem(item, track));

  const soonest = fits.toSorted((a, b) =>
    (findFreeTime(a)?.day ?? "9999").localeCompare(findFreeTime(b)?.day ?? "9999"),
  );

  const track = asked ? (fits.includes(asked) ? asked : null) : (soonest[0] ?? null);
  return { others: fits.filter((one) => one !== track), track };
}

/** The class whose board a lesson opens on: the one it's for, or the oldest of theirs when none follows the item. */
function pickBoard(
  track: TeachingTrack | null,
  tracks: readonly TeachingTrack[],
): LibraryPage["board"] {
  const [oldest = null] = tracks.toSorted((a, b) => (b.age ?? 0) - (a.age ?? 0));
  return track ?? oldest;
}

/** A class that could have an item: when it would, or the plan it has already. */
export type ClassForItem = {
  planned: PlannedClass | null;
  time: ClassTime | null;
  track: TeachingTrack;
};

function toClassFor(itemId: string, track: TeachingTrack): ClassForItem {
  return {
    planned:
      track.planned.find(({ itemIds, state }) => state === "planned" && itemIds.includes(itemId)) ??
      null,
    time: findFreeTime(track),
    track,
  };
}

export type LibraryPage = {
  /** For a code of an exam's own list, the topics it asks about. Nobody plans from the code itself. */
  asksAbout: FoundItem[];
  /** Whose board a lesson opens on. Null for whoever has no class. */
  board: Pick<TeachingTrack, "classId" | "classSubjectId"> | null;
  item: LibraryItem;
  lessons: WrittenLesson[];
  /** Some of its lessons aren't ready, and the ones here can be used meanwhile. */
  moreLessons: boolean;
  /** Something to write is on its way, and the rest can be used meanwhile. */
  moreWriting: boolean;
  /** Other classes of theirs that follow it too, the soonest to have it first. */
  others: ClassForItem[];
  plan: SharedPlan | null;
  /** The plan it already has in this class. */
  planned: PlannedClass | null;
  /** Something to give the class to write, for an item about writing. */
  task: SharedTask | null;
  /** When the class would have it. */
  time: ClassTime | null;
  track: TeachingTrack | null;
  /** How many the bank has about it, for the class it's opened for. */
  questions: number;
  /** Null when there's a class to give. */
  wait: ItemWait | null;
};

/** One code of an exam's list: what it asks, and the topics behind it. */
async function getExamPage(item: LibraryItem): Promise<SchoolAnswer<LibraryPage>> {
  const covered = await listCovered(item.id);
  const written = new Set(await listWrittenItems(toIdKey(covered.map(({ id }) => id))));

  return {
    data: {
      asksAbout: covered.map(({ gradeKeys, ...named }) => ({
        ...named,
        // Its own page finds them.
        classes: [],
        // One of several grades says so by its code.
        gradeKey: gradeKeys.length === 1 ? (gradeKeys[0] ?? null) : null,
        isWritten: written.has(named.id),
      })),
      board: null,
      item,
      lessons: [],
      moreLessons: false,
      moreWriting: false,
      others: [],
      plan: null,
      planned: null,
      questions: (await listAskableSkills({ age: null, itemId: item.id })).questions,
      task: null,
      time: null,
      track: null,
      wait: null,
    },
    status: "ready",
  };
}

/** What somebody teaches, or the class they came from when they look after it and don't teach it. */
async function readTeachingFor(
  classSubjectId: string | undefined,
): Promise<SchoolAnswer<Teaching>> {
  const mine = await askSchool(listTeaching, { range: AHEAD });

  if (
    !classSubjectId ||
    mine.status !== "ready" ||
    mine.data.tracks.some((track) => track.classSubjectId === classSubjectId)
  ) {
    return mine;
  }

  const theirs = await askSchool(listTeaching, { classSubjectId, range: AHEAD });
  return theirs.status === "ready" && theirs.data.tracks.length > 0 ? theirs : mine;
}

/** One official item: what it says, what's ready to teach it, and the class it would go to. */
export async function getLibraryPage({
  classSubjectId,
  gradeKey,
  itemId,
  schoolId: openedIn,
}: {
  classSubjectId?: string;
  gradeKey?: string;
  itemId: string;
  /** The school on screen, for whoever didn't come from a class. */
  schoolId: string;
}): Promise<SchoolAnswer<LibraryPage>> {
  "use cache: private";

  const teaching = await readTeachingFor(classSubjectId);

  if (teaching.status !== "ready") {
    return teaching;
  }

  // Somebody with classes in two schools may come from the other one's.
  const { schools, tracks: all } = teaching.data;
  const forSubject = all.filter((track) => track.classSubjectId === classSubjectId);
  const asked =
    gradeKey === undefined ? forSubject[0] : forSubject.find((one) => one.gradeKey === gradeKey);
  if (classSubjectId && gradeKey !== undefined && !asked) {
    return { status: "notFound" };
  }

  const schoolId = asked?.schoolId ?? openedIn;
  const tracks = all.filter((track) => track.schoolId === schoolId);

  const [found, plans, shared, tasks, made] = await Promise.all([
    readLibraryItem({ itemId, schoolId }),
    listItemPlans(itemId),
    listItemLessons(itemId),
    listItemTasks(itemId),
    askSchool(listOwnLessons, { schoolId }),
  ]);

  if (made.status !== "ready") {
    return made;
  }

  if (found.status !== "ready") {
    return found;
  }

  const item = found.data;

  if (item.isExam) {
    return getExamPage(item);
  }

  const { others, track } = pickTrack({
    asked:
      gradeKey === undefined ? (forSubject.find((one) => followsItem(item, one)) ?? asked) : asked,
    item,
    tracks,
  });
  const school = schools.find(({ id }) => id === track?.schoolId);

  const language = getTeachingLanguage(school?.languages ?? [item.language]);
  const age = track?.age ?? null;
  const plan = pickPlan({ age, language, plans });
  const task = pickPlan({ age, language, plans: tasks });

  const own = await listWrittenLessons(
    made.data.lessons
      .filter((lesson) => lesson.itemId === itemId)
      .flatMap((lesson) => toLessonId(lesson) ?? []),
  );

  const isAsked = tracks
    .flatMap((one) => one.planned)
    .some(({ itemIds, planId }) => planId === null && itemIds.includes(itemId));

  const wait = plan
    ? null
    : await getItemWait({
        age,
        isAsked,
        isShared: item.isShared,
        isWriting: item.isWriting,
        itemId,
        language,
        schoolId,
      });

  const { questions } = await listAskableSkills({ age, itemId });
  const hasSome = shared.length > 0 || plan !== null || task !== null;
  // Somebody writing its class says the same.
  const saysMore = hasSome && wait?.kind !== "writing";

  return {
    data: {
      asksAbout: [],
      board: pickBoard(track, tracks),
      item,
      lessons: [...own, ...shared],
      ...(await readMoreToCome({ age, hasLessons: shared.length > 0, itemId, language, saysMore })),
      others: others.map((one) => toClassFor(itemId, one)),
      plan,
      planned: track && toClassFor(itemId, track).planned,
      questions,
      task,
      time: track && findFreeTime(track),
      track,
      wait,
    },
    status: "ready",
  };
}
