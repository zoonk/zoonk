import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { SCHOOL_LIBRARY_CACHE_TAG } from "../../cache/tags";
import {
  type ContentPayment,
  type ItemPiece,
  type WantedItem,
  type WritingKey,
} from "../../library/official-units/claim-writing";
import { hasQuietRuns } from "../../library/official-units/writing-rows";
import { readSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  hasDueSchoolWork,
  takeDueSchoolWork,
} from "../due/school-due";
import { listGradeItems } from "../library/shared-items";
import { type Wish, claimWishes } from "./claim-wishes";
import { findPayment, listPieces } from "./content-payment";
import { type ItemState, readContentState } from "./content-state";
import { listFamilyLanguages } from "./family-languages";
import { findUnits } from "./find-units";
import { type HomeTranslation, claimHomeTranslations, listHomeTranslations } from "./home-idea";
import { wishForOwnLesson } from "./own-lesson-work";
import { type PlacedCourse, findPlacedCourses, placeCourses } from "./place-courses";
import { type AskedTrack, addGiven, readAskedCourse, readAskedItem } from "./read-asked";

const KINDS = ["writeItem", "writeCourse", "writeOwnLesson"] as const;
const MOST_TAKEN = 200;
const LOOK_AGAIN_MS = 600_000;
/** Needed later than this, a unit may wait for the cheaper price. */
const DAYS_TO_WAIT = 7;
/** After every real day. */
const NO_DAY = "9999-12-31";

/** One unit somebody asked for, with who'd pay and the day it's needed. */
/** `turn`: it's being written, or soon will be. `money`: nobody pays for it today. */
type Wait = "money" | "nothing" | "turn";

/** What became of one school's ask. */
type Answer = {
  courses: PlacedCourse[];
  /** What this class started, whose ideas for home its families read in their own languages. */
  home: HomeTranslation[];
  waitsFor: Wait;
  wishes: Wish[];
  work: TakenWork;
};

export async function hasContentToWrite(now: Date): Promise<boolean> {
  const waiting = await Promise.all([
    ...KINDS.map((kind) => hasDueSchoolWork({ kind, now })),
    hasQuietRuns(now),
  ]);

  return waiting.includes(true);
}

/** What nobody has of these, for one age and language, and whether somebody is on it. */
function pickMissing({
  itemIds,
  pieces,
  state,
  track: { gradeKey, language, minutes, stage, subjectKey },
}: {
  itemIds: readonly string[];
  pieces: readonly ItemPiece[];
  state: ReadonlyMap<string, ItemState>;
  track: AskedTrack;
}): { isBeingWritten: boolean; items: WantedItem[] } {
  const stateOf = (itemId: string, piece: ItemPiece) => state.get(itemId)?.[piece] ?? "none";

  return {
    isBeingWritten: itemIds.some((id) => pieces.some((piece) => stateOf(id, piece) === "writing")),
    items: itemIds.flatMap((itemId) => {
      const missing = pieces.filter((piece) => stateOf(itemId, piece) === "none");

      return missing.length > 0
        ? [{ gradeKey, itemId, language, minutes, pieces: missing, stage, subjectKey }]
        : [];
    }),
  };
}

function getWait({ isBeingWritten, wishes }: { isBeingWritten: boolean; wishes: number }): Wait {
  return isBeingWritten || wishes > 0 ? "turn" : "nothing";
}

type Payer = { payment: ContentPayment | null; pieces: ItemPiece[] };

/**
 * What's written is everyone's, so the item says what subject it's of. A class of another subject may plan it
 * too, and gets the same.
 */
function pickSubject({ subjectKeys }: { subjectKeys: string[] }, track: AskedTrack): string {
  const [first = track.subjectKey] = subjectKeys;
  return subjectKeys.includes(track.subjectKey) ? track.subjectKey : first;
}

async function wishForItem({
  now,
  work,
}: {
  now: Date;
  work: TakenWork;
}): Promise<{ asked: Awaited<ReturnType<typeof readAskedItem>> } & Payer> {
  const item = await readSharedLibrary((db) =>
    db.curriculumItem.findFirst({
      select: { gradeKeys: true, subjectKeys: true },
      where: { id: work.rowId, schoolId: SHARED_LIBRARY },
    }),
  );

  // A school's own curriculum is its own: nothing written from it would be everyone's.
  const found =
    item !== null &&
    (await workInSchool(work.schoolId, async ({ db, school }) => ({
      asked: await readAskedItem({ db, itemId: work.rowId, now, school }),
      school,
    })));

  return found
    ? {
        asked: found.asked.flatMap(({ neededOn, track }) =>
          item.gradeKeys.includes(track.gradeKey)
            ? [{ neededOn, track: { ...track, subjectKey: pickSubject(item, track) } }]
            : [],
        ),
        payment: await findPayment({ now, school: found.school }),
        pieces: listPieces(found.school),
      }
    : { asked: [], payment: null, pieces: [] };
}

/** One item somebody planned a class on. */
async function answerItem({ now, work }: { now: Date; work: TakenWork }): Promise<Answer> {
  const { asked, payment, pieces } = await wishForItem({ now, work });
  const itemIds = [work.rowId];

  const answers = await Promise.all(
    asked.map(async ({ neededOn, track }) => ({
      neededOn,
      ...pickMissing({
        itemIds,
        pieces,
        state: await readContentState({ itemIds, language: track.language, stage: track.stage }),
        track,
      }),
    })),
  );

  const missing = answers.filter(({ items }) => items.length > 0);

  const wishes = missing.flatMap(({ items, neededOn }) =>
    payment ? [{ canWait: false, items, neededOn, payment }] : [],
  );

  const isBeingWritten = answers.some((answer) => answer.isBeingWritten);

  return {
    courses: [],
    home: [],
    waitsFor:
      missing.length > 0 && !payment ? "money" : getWait({ isBeingWritten, wishes: wishes.length }),
    wishes,
    work,
  };
}

async function wishForTrack({
  now,
  payment,
  pieces,
  track,
}: {
  now: Date;
  payment: ContentPayment;
  pieces: readonly ItemPiece[];
  track: AskedTrack;
}): Promise<{ isBeingWritten: boolean; wishes: Wish[] }> {
  const items = await listGradeItems(track);

  const units = findUnits({
    isOnlyFirst: payment.payer === "trial",
    itemIds: items.map(({ id }) => id),
    startedIds: new Set(track.startedIds),
  });

  const state = await readContentState({
    itemIds: units.flatMap(({ itemIds }) => itemIds),
    language: track.language,
    stage: track.stage,
  });

  const soon = addIsoDays({ day: getIsoDay({ now, timeZone: "UTC" }), days: DAYS_TO_WAIT });

  const answers = units.map(({ classesBefore, itemIds }) => {
    const neededOn = track.nextDays[classesBefore] ?? NO_DAY;
    const missing = pickMissing({ itemIds, pieces, state, track });
    return { ...missing, canWait: classesBefore > 0 && neededOn > soon, neededOn };
  });

  return {
    isBeingWritten: answers.some((answer) => answer.isBeingWritten),
    wishes: answers.flatMap(({ canWait, items: left, neededOn }) =>
      left.length > 0 ? [{ canWait, items: left, neededOn, payment }] : [],
    ),
  };
}

/** A class's course: the unit it's in and the one after. */
async function answerCourse({ now, work }: { now: Date; work: TakenWork }): Promise<Answer> {
  const found = await workInSchool(work.schoolId, async ({ db, school }) => ({
    asked: await readAskedCourse({ classSubjectId: work.rowId, db, now, school }),
    languages: await listFamilyLanguages(db),
    school,
  }));

  if (!found || found.school.plan.state === "closed") {
    return { courses: [], home: [], waitsFor: "nothing", wishes: [], work };
  }

  const tracks = await addGiven(found.asked);
  const courses = await findPlacedCourses(tracks);
  const payment = await findPayment({ now, school: found.school });

  if (!payment) {
    return { courses, home: [], waitsFor: "money", wishes: [], work };
  }

  // A teacher with no plan has one item at a time written, when they plan it.
  if (payment.payer === "alone") {
    return {
      courses,
      home: [],
      waitsFor: courses.length > 0 ? "money" : "nothing",
      wishes: [],
      work,
    };
  }

  const pieces = listPieces(found.school);

  const answers = await Promise.all(
    tracks.map((track) => wishForTrack({ now, payment, pieces, track })),
  );

  const wishes = answers.flatMap((answer) => answer.wishes);
  const isBeingWritten = answers.some((answer) => answer.isBeingWritten);

  const home = await Promise.all(
    tracks.map(({ stage, startedIds }) =>
      listHomeTranslations({ itemIds: startedIds, languages: found.languages, stage }),
    ),
  );

  return {
    courses,
    home: home.flat(),
    waitsFor: getWait({ isBeingWritten, wishes: wishes.length }),
    wishes,
    work,
  };
}

/** One lesson from a teacher's own file. */
async function answerOwnLesson({ now, work }: { now: Date; work: TakenWork }): Promise<Answer> {
  return { courses: [], home: [], work, ...(await wishForOwnLesson({ now, work })) };
}

function answerWork({ now, work }: { now: Date; work: TakenWork }): Promise<Answer> {
  if (work.kind === "writeOwnLesson") {
    return answerOwnLesson({ now, work });
  }

  return (work.kind === "writeItem" ? answerItem : answerCourse)({ now, work });
}

const WAIT_MS = { money: MS_PER_DAY, turn: LOOK_AGAIN_MS } as const;

/** Finishes what a school no longer waits for, and says when to look at the rest again. */
async function settle({
  answer: { courses, waitsFor, work },
  now,
}: {
  answer: Answer;
  now: Date;
}): Promise<void> {
  const { kind, rowId, schoolId } = work;

  await workInSchool(schoolId, async ({ db }) => {
    const isPlaced = await placeCourses({ classSubjectId: rowId, courses, db });
    // The course comes with its first lessons, which this school's plan may not have.
    const wait = waitsFor === "nothing" && !isPlaced ? "money" : waitsFor;

    await (wait === "nothing"
      ? finishSchoolWork(db, { kind, rowId })
      : delaySchoolWork(db, { dueAt: new Date(now.getTime() + WAIT_MS[wait]), kind, rowId }));
  });
}

/** What to start: one run for each item, and the ideas for home to put in another language. */
export type TakenContent = { home: HomeTranslation[]; runs: WritingKey[] };

/**
 * Reads what schools are owed and claims what nobody has, the soonest class first. It starts nothing: whoever
 * calls it starts one run for each, and a claim whose run never started is found by `listQuietRuns`.
 */
export async function takeContentWork(now: Date): Promise<TakenContent> {
  const taken = await Promise.all(
    KINDS.map((kind) => takeDueSchoolWork({ kind, limit: MOST_TAKEN, now })),
  );

  return claimOwedContent({ now, owed: taken.flat() });
}

/** The same for work somebody already took. */
export async function claimOwedContent({
  now,
  owed,
}: {
  now: Date;
  owed: readonly TakenWork[];
}): Promise<TakenContent> {
  const answers: Answer[] = [];

  for (const work of owed) {
    // oxlint-disable-next-line no-await-in-loop -- Each one opens its school, on a connection everybody shares.
    answers.push(await answerWork({ now, work }));
  }

  const { full, runs } = await claimWishes({ wishes: answers.flatMap(({ wishes }) => wishes) });

  for (const answer of answers) {
    // oxlint-disable-next-line no-await-in-loop -- See above.
    await settle({
      answer: full.has(answer.work.schoolId) ? { ...answer, waitsFor: "money" } : answer,
      now,
    });
  }

  if (runs.length > 0) {
    revalidateCourseContent([SCHOOL_LIBRARY_CACHE_TAG]);
  }

  const home = new Map(
    answers.flatMap((answer) => answer.home.map((one) => [`${one.planId}:${one.to}`, one])),
  );

  return { home: await claimHomeTranslations({ now, wanted: [...home.values()] }), runs };
}
