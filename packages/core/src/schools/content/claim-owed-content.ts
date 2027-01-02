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
import { readSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, delaySchoolWork, finishSchoolWork } from "../due/school-due";
import { listGradeItems } from "../library/shared-items";
import { type Wish, claimWishes } from "./claim-wishes";
import { findPayment, listPieces } from "./content-payment";
import { type ItemState, readContentState } from "./content-state";
import { listFamilyLanguages } from "./family-languages";
import { type FoundUnit, findUnits } from "./find-units";
import { type HomeTranslation, claimHomeTranslations, listHomeTranslations } from "./home-idea";
import { wishForLanguage } from "./language-work";
import { wishForOwnLesson } from "./own-lesson-work";
import { isQuestionsKind, wishForQuestions } from "./question-work";
import { type AskedTrack, addGiven, readAskedCourse, readAskedItem } from "./read-asked";

const LOOK_AGAIN_MS = 600_000;
/** What a few questions take, and a teacher is on the page. */
const LOOK_SOON_MS = 60_000;
/** Needed later than this, a unit may wait for the cheaper price. */
const DAYS_TO_WAIT = 7;
/** After every real day. */
const NO_DAY = "9999-12-31";

/** `turn` and `soon`: it's being written, or soon will be. `money`: nobody pays for it today. */
type Wait = "money" | "nothing" | "soon" | "turn";

/** What became of one school's ask. */
type Answer = {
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
        with: { framework: { columns: { publisherId: true } } },
      })
      .then((row) => (row ? { ...row, curriculum: row.framework.publisherId } : null)),
  );

  // A school's own curriculum is its own: nothing written from it would be everyone's.
  const found =
    item !== null &&
    (await workInSchool(work.schoolId, async ({ db, school }) => ({
      asked: await readAskedItem({ db, item, itemId: work.rowId, now, school }),
      school,
    })));

  return found
    ? {
        asked: found.asked.map(({ neededOn, track }) => ({
          neededOn,
          track: { ...track, subjectKey: pickSubject(item, track) },
        })),
        payment: await findPayment({ now, school: found.school }),
        piecesFor: (stage) => listPieces(item, stage),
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
    home: [],
    waitsFor:
      missing.length > 0 && !payment ? "money" : getWait({ isBeingWritten, wishes: wishes.length }),
    wishes,
    work,
  };
}

/**
 * Whoever tries it out has each topic they pick written, and nothing around it. A course they added before
 * picking any starts with its first one.
 */
function findTrialUnits({
  itemIds,
  startedIds,
}: {
  itemIds: readonly string[];
  startedIds: readonly string[];
}): FoundUnit[] {
  return startedIds.length === 0 ? [{ classesBefore: 0, itemIds: itemIds.slice(0, 1) }] : [];
}

async function wishForTrack({
  now,
  payment,
  track,
}: {
  now: Date;
  payment: ContentPayment;
  track: AskedTrack;
}): Promise<{ isBeingWritten: boolean; wishes: Wish[] }> {
  const items = await listGradeItems(track);

  const piecesOf = new Map(items.map((item) => [item.id, listPieces(item, track.stage)]));

  const all = items.map(({ id }) => id);

  const units =
    payment.payer === "trial"
      ? findTrialUnits({ itemIds: all, startedIds: track.startedIds })
      : findUnits({ itemIds: all, startedIds: new Set(track.startedIds) });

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

/** A class's course: the unit it's in and the one after. */
async function answerCourse({ now, work }: { now: Date; work: TakenWork }): Promise<Answer> {
  const found = await workInSchool(work.schoolId, async ({ db, school }) => ({
    asked: await readAskedCourse({ classSubjectId: work.rowId, db, now, school }),
    languages: await listFamilyLanguages(db),
    school,
  }));

  if (!found || found.school.plan.state === "closed") {
    return { home: [], waitsFor: "nothing", wishes: [], work };
  }

  const tracks = await addGiven(found.asked);
  const payment = await findPayment({ now, school: found.school });

  if (!payment) {
    return { home: [], waitsFor: "money", wishes: [], work };
  }

  const answers = await Promise.all(tracks.map((track) => wishForTrack({ now, payment, track })));

  const wishes = answers.flatMap((answer) => answer.wishes);
  const isBeingWritten = answers.some((answer) => answer.isBeingWritten);

  const home = await Promise.all(
    tracks.map(({ stage, startedIds }) =>
      listHomeTranslations({ itemIds: startedIds, languages: found.languages, stage }),
    ),
  );

  return {
    home: home.flat(),
    waitsFor: getWait({ isBeingWritten, wishes: wishes.length }),
    wishes,
    work,
  };
}

/** Work whose answer is the same whoever's class it's for. */
const STANDALONE = {
  writeLanguageLesson: wishForLanguage,
  writeOwnLesson: wishForOwnLesson,
} as const;

function findStandalone(kind: TakenWork["kind"]) {
  if (isQuestionsKind(kind)) {
    return wishForQuestions;
  }

  return kind === "writeLanguageLesson" || kind === "writeOwnLesson" ? STANDALONE[kind] : null;
}

async function answerWork({ now, work }: { now: Date; work: TakenWork }): Promise<Answer> {
  const wish = findStandalone(work.kind);

  if (wish) {
    return { home: [], work, ...(await wish({ now, work })) };
  }

  return (work.kind === "writeItem" ? answerItem : answerCourse)({ now, work });
}

const WAIT_MS = { money: MS_PER_DAY, soon: LOOK_SOON_MS, turn: LOOK_AGAIN_MS } as const;

/** Finishes what a school no longer waits for, and says when to look at the rest again. */
async function settle({
  answer: { waitsFor, work },
  now,
}: {
  answer: Answer;
  now: Date;
}): Promise<void> {
  const { kind, rowId, schoolId } = work;

  await workInSchool(schoolId, async ({ db }) => {
    await (waitsFor === "nothing"
      ? finishSchoolWork(db, { kind, rowId })
      : delaySchoolWork(db, { dueAt: new Date(now.getTime() + WAIT_MS[waitsFor]), kind, rowId }));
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
