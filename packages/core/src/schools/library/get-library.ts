import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toIdKey } from "../../library/_utils/shared-rows";
import { listWrittenLessons } from "../../library/lessons/list-written-lessons";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getItemWait } from "../content/get-item-wait";
import { listOwnLessonStates } from "../content/own-lesson-work";
import { defineSchoolTask } from "../phone/define-school-task";
import {
  type Teaching,
  type TeachingTrack,
  listTeaching,
  plannedSchema,
  teachingSchema,
  timeSchema,
  trackSchema,
} from "../teaching/list-teaching";
import {
  findFreeTime,
  getTeachingLanguage,
  listSuggestions,
  suggestionSchema,
} from "../teaching/teaching-days";
import { canWriteFor } from "../work/old-enough";
import { listCovered } from "./exam-lists";
import { foundItemSchema } from "./find-in-library";
import { listItemLessons } from "./item-lessons";
import {
  type LibraryItem,
  itemWaitSchema,
  libraryItemSchema,
  sharedPlanSchema,
  sharedTaskSchema,
  writtenLessonSchema,
} from "./library-contract";
import { readMoreToCome } from "./more-to-come";
import { listOwnLessons } from "./own-lessons";
import { listItemPlans, listWrittenItems, pickPlan } from "./shared-items";
import { listItemTasks } from "./shared-tasks";
import { listTrackItems, readLibraryItem } from "./teaching-tracks";

const DAYS_AHEAD = 21;

const AHEAD = { days: DAYS_AHEAD, kind: "ahead" } as const;

const nextForClassSchema = suggestionSchema.extend({ track: trackSchema });
export type NextForClass = z.output<typeof nextForClassSchema>;

/** A lesson from a teacher's file, with a class of theirs that could have it. */
const ownLibraryLessonSchema = z.object({
  id: z.string(),
  /** `stopped`: it failed, and they can ask again. `noneLeft`: the school's plan has nothing left for new ones. */
  state: z.enum(["noneLeft", "ready", "stopped", "writing"]),
  title: z.string(),
  track: trackSchema.nullable(),
});
export type OwnLibraryLesson = z.output<typeof ownLibraryLessonSchema>;

async function readOwnLessons({
  schoolId,
  tracks,
}: {
  schoolId: string;
  tracks: readonly TeachingTrack[];
}): Promise<OwnLibraryLesson[]> {
  const answer = await askSchool(listOwnLessons, { schoolId });
  const lessons = answer.status === "ready" ? answer.data.lessons : [];
  const states = await listOwnLessonStates({ lessons, schoolId });

  return lessons.map(({ gradeKey, id, subjectKey, title }) => ({
    id,
    state: states.get(id) ?? "stopped",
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
  return schools[0]?.writesFromFiles
    ? tracks.filter(({ age }) => age !== null && canWriteFor(age))
    : [];
}

export async function getFileClasses({ schoolId }: { schoolId: string }) {
  "use cache: private";

  const answer = await askSchool(listTeaching, { range: { days: 0, kind: "ahead" }, schoolId });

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

  const answer = await askSchool(listTeaching, { range: AHEAD, schoolId });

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
    item.isOffered &&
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

const libraryPageSchema = z.object({
  /** For a code of an exam's own list, the topics it asks about. Nobody plans from the code itself. */
  asksAbout: z.array(foundItemSchema),
  item: libraryItemSchema,
  lessons: z.array(writtenLessonSchema),
  /** Some of its lessons aren't ready, and the ones here can be used meanwhile. */
  moreLessons: z.boolean(),
  /** Something to write is on its way, and the rest can be used meanwhile. */
  moreWriting: z.boolean(),
  /** Another class of theirs that follows it too. */
  others: z.array(trackSchema),
  plan: sharedPlanSchema.nullable(),
  /** The plan it already has in this class. */
  planned: plannedSchema.nullable(),
  /** Something to give the class to write, for an item about writing. */
  task: sharedTaskSchema.nullable(),
  /** When the class would have it. */
  time: timeSchema.nullable(),
  track: trackSchema.nullable(),
  /** Null when there's a class to give. */
  wait: itemWaitSchema.nullable(),
});
export type LibraryPage = z.output<typeof libraryPageSchema>;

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
      item,
      lessons: [],
      moreLessons: false,
      moreWriting: false,
      others: [],
      plan: null,
      planned: null,
      task: null,
      time: null,
      track: null,
      wait: null,
    },
    status: "ready",
  };
}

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

  const teaching = await askSchool(listTeaching, { range: AHEAD });

  if (teaching.status !== "ready") {
    return teaching;
  }

  // Somebody with classes in two schools may come from the other one's.
  const { schools, tracks: all } = teaching.data;
  const asked = all.find((track) => track.classSubjectId === classSubjectId);
  const schoolId = asked?.schoolId ?? openedIn;
  const tracks = all.filter((track) => track.schoolId === schoolId);

  const [found, plans, shared, tasks, made] = await Promise.all([
    readLibraryItem({ itemId, schoolId }),
    listItemPlans(itemId),
    listItemLessons(itemId),
    listItemTasks(itemId),
    askSchool(listOwnLessons, { schoolId }),
  ]);

  if (found.status !== "ready") {
    return found;
  }

  const item = found.data;

  if (item.isExam) {
    return getExamPage(item);
  }

  const { others, track } = pickTrack({ classSubjectId, item, tracks });
  const school = schools.find(({ id }) => id === track?.schoolId);

  const language = getTeachingLanguage(school?.languages ?? [item.language]);
  const age = track?.age ?? null;
  const plan = pickPlan({ age, language, plans });
  const task = pickPlan({ age, language, plans: tasks });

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
    : await getItemWait({
        age,
        isAsked,
        isShared: item.isShared,
        isWriting: item.isWriting,
        itemId,
        language,
        schoolId,
      });

  const hasSome = shared.length > 0 || plan !== null || task !== null;
  // Somebody writing its class says the same.
  const saysMore = hasSome && wait?.kind !== "writing";

  return {
    data: {
      asksAbout: [],
      item,
      lessons: [...own, ...shared],
      ...(await readMoreToCome({ age, hasLessons: shared.length > 0, itemId, language, saysMore })),
      others,
      plan,
      planned:
        track?.planned.find(
          ({ itemIds, state }) => state === "planned" && itemIds.includes(itemId),
        ) ?? null,
      task,
      time: track && findFreeTime(track),
      track,
      wait,
    },
    status: "ready",
  };
}

export const openLibrary = defineSchoolTask({
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "openLibrary",
  output: z.object({
    canBringFile: z.boolean(),
    next: z.array(nextForClassSchema),
    own: z.array(ownLibraryLessonSchema),
    teaches: z.boolean(),
  }),
  run: getLibraryHome,
});

export const openLibraryItem = defineSchoolTask({
  input: z.strictObject({
    classSubjectId: uuidSchema().optional(),
    itemId: uuidSchema(),
    /** The school on screen, for whoever didn't come from a class. */
    schoolId: uuidSchema(),
  }),
  name: "openLibraryItem",
  output: libraryPageSchema,
  run: getLibraryPage,
});

export const listFileClasses = defineSchoolTask({
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listFileClasses",
  output: z.object({
    classes: z.array(trackSchema),
    languages: teachingSchema.shape.schools.element.shape.languages,
  }),
  run: getFileClasses,
});
