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
  forecastItems,
} from "../../library/official-units/claim-writing";
import { type SchoolFacts } from "../access/school-facts";
import { readSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, delaySchoolWork, finishSchoolWork } from "../due/school-due";
import { listGradeItems } from "../library/shared-items";
import { type Wish, claimWishes } from "./claim-wishes";
import { findPayment, listPieces } from "./content-payment";
import { type ItemState, readContentState } from "./content-state";
import { listFamilyLanguages } from "./family-languages";
import { UNIT_ITEMS, findUnits } from "./find-units";
import { type HomeTranslation, claimHomeTranslations, listHomeTranslations } from "./home-idea";
import { wishForOwnLesson } from "./own-lesson-work";
import { type PlacedCourse, findPlacedCourses, placeCourses } from "./place-courses";
import { type AskedTrack, addGiven, readAskedCourse, readAskedItem } from "./read-asked";

const LOOK_AGAIN_MS = 600_000;
/** Needed later than this, a unit may wait for the cheaper price. */
const DAYS_TO_WAIT = 7;
/** After every real day. */
const NO_DAY = "9999-12-31";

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

/** An item, and what this school gets of it. */
type OwedItem = { itemId: string; pieces: readonly ItemPiece[] };

/** What nobody has of these, for one age and language, and whether somebody is on it. */
function pickMissing({
  owed,
  state,
  track: { gradeKey, language, minutes, stage, subjectKey },
}: {
  owed: readonly OwedItem[];
  state: ReadonlyMap<string, ItemState>;
  track: AskedTrack;
}): { isBeingWritten: boolean; items: WantedItem[] } {
  const stateOf = (itemId: string, piece: ItemPiece) => state.get(itemId)?.[piece] ?? "none";

  return {
    isBeingWritten: owed.some(({ itemId, pieces }) =>
      pieces.some((piece) => stateOf(itemId, piece) === "writing"),
    ),
    items: owed.flatMap(({ itemId, pieces }) => {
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

type Payer = {
  payment: ContentPayment | null;
  piecesFor: (stage: AskedTrack["stage"]) => ItemPiece[];
};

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
    db.query.curriculumItems
      .findFirst({
        columns: { gradeKeys: true, isWriting: true, subjectKeys: true },
        where: { id: work.rowId, schoolId: SHARED_LIBRARY },
      })
      .then((row) => row ?? null),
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
        piecesFor: (stage) => listPieces(found.school, item, stage),
      }
    : { asked: [], payment: null, piecesFor: () => [] };
}

/** One item somebody planned a class on. */
async function answerItem({ now, work }: { now: Date; work: TakenWork }): Promise<Answer> {
  const { asked, payment, piecesFor } = await wishForItem({ now, work });
  const itemIds = [work.rowId];

  const answers = await Promise.all(
    asked.map(async ({ neededOn, track }) => ({
      neededOn,
      ...pickMissing({
        owed: [{ itemId: work.rowId, pieces: piecesFor(track.stage) }],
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
  school,
  track,
}: {
  now: Date;
  payment: ContentPayment;
  school: SchoolFacts;
  track: AskedTrack;
}): Promise<{ isBeingWritten: boolean; wishes: Wish[] }> {
  const items = await listGradeItems(track);

  const piecesOf = new Map(items.map((item) => [item.id, listPieces(school, item, track.stage)]));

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
    const owed = itemIds.map((itemId) => ({ itemId, pieces: piecesOf.get(itemId) ?? [] }));
    const missing = pickMissing({ owed, state, track });
    return { ...missing, canWait: classesBefore > 0 && neededOn > soon, neededOn };
  });

  return {
    isBeingWritten: answers.some((answer) => answer.isBeingWritten),
    wishes: answers.flatMap(({ canWait, items: left, neededOn }) =>
      left.length > 0 ? [{ canWait, items: left, neededOn, payment }] : [],
    ),
  };
}

/** A small school's plan never has enough for a whole unit, so it has one item at a time written, when it's planned. */
function holdsUnit({ payment, school }: { payment: ContentPayment; school: SchoolFacts }): boolean {
  const unitUsd =
    UNIT_ITEMS * forecastItems([{ pieces: listPieces(school, { isWriting: false }) }]);

  return payment.limits.every(({ limitUsd }) => limitUsd >= unitUsd);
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

  const answers = await Promise.all(
    tracks.map((track) => wishForTrack({ now, payment, school: found.school, track })),
  );

  const wishes = holdsUnit({ payment, school: found.school })
    ? answers.flatMap((answer) => answer.wishes)
    : [];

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
 * Claims what nobody has of what these schools are owed, the soonest class first. It starts nothing: whoever
 * calls it starts one run for each, and a claim whose run never started is found by `listQuietRuns`.
 */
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
