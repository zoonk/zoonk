import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { readFileLesson } from "../../library/lessons/keep-file-lessons";
import { type ContentPayment, listFullLimits } from "../../library/official-units/claim-writing";
import { listClaimed } from "../../library/official-units/writing-rows";
import { type SchoolFacts, readSchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork } from "../due/school-due";
import { hasLessons } from "../plans/school-plan";
import { type Wish } from "./claim-wishes";
import { findPayment } from "./content-payment";

const PIECES = ["ownLesson"] as const;
/** A lesson is as long as its topic, whatever the class's hour. */
const LESSON_MINUTES = 10;

/** `asked`: nobody has it yet. `stopped`: it failed for good, and whoever teaches it may ask again. */
type OwnLessonState = "asked" | "ready" | "stopped" | "writing";

type Asked = { askedAt: Date; id: string };

/** Where its writing is, which isn't the school's own record. Null when the lesson is gone. */
export async function loadOwnLesson(id: string) {
  const lesson = await readFileLesson(id);

  if (!lesson) {
    return null;
  }

  const { isReady, language, stage } = lesson;
  const [row = null] = await listClaimed({ itemIds: [id], language, stage });
  return { isReady, language, row, stage };
}

type Loaded = Awaited<ReturnType<typeof loadOwnLesson>>;

export function getOwnLessonState({
  askedAt,
  loaded,
}: Pick<Asked, "askedAt"> & { loaded: Loaded }): OwnLessonState {
  // Its pictures may still be on their way after its words are ready.
  if (loaded?.row?.state === "writing") {
    return "writing";
  }

  if (loaded?.isReady) {
    return "ready";
  }

  const endedAt = loaded?.row?.endedAt;
  return !loaded || (endedAt && endedAt >= askedAt) ? "stopped" : "asked";
}

/** Lessons are for a plan that has them, a school's own too. */
async function findLessonPayment({
  now,
  school,
}: {
  now: Date;
  school: Pick<SchoolFacts, "id" | "plan">;
}): Promise<ContentPayment | null> {
  return hasLessons(school.plan) ? findPayment({ now, school }) : null;
}

/** What one lesson a teacher asked for from their own file still needs. */
export async function wishForOwnLesson({
  now,
  work: { rowId, schoolId },
}: {
  now: Date;
  work: TakenWork;
}): Promise<{ waitsFor: "money" | "nothing" | "turn"; wishes: Wish[] }> {
  const found = await workInSchool(schoolId, async ({ db, school }) => ({
    own: await db.query.ownLessons.findFirst({ where: { id: rowId } }),
    school,
  }));

  const loaded = await loadOwnLesson(rowId);

  if (!found?.own || !loaded) {
    return { waitsFor: "nothing", wishes: [] };
  }

  const state = getOwnLessonState({ askedAt: found.own.askedAt, loaded });

  if (state !== "asked") {
    return { waitsFor: state === "writing" ? "turn" : "nothing", wishes: [] };
  }

  const payment = await findLessonPayment({ now, school: found.school });

  if (!payment) {
    return { waitsFor: "money", wishes: [] };
  }

  const { gradeKey, id: itemId, subjectKey } = found.own;
  const { language, row, stage } = loaded;

  return {
    waitsFor: "turn",
    wishes: [
      {
        canWait: false,
        items: [
          {
            gradeKey,
            isAgain: row !== null,
            itemId,
            language,
            minutes: LESSON_MINUTES,
            pieces: [...PIECES],
            stage,
            subjectKey,
          },
        ],
        // Its teacher is waiting for it.
        neededOn: getIsoDay({ now, timeZone: "UTC" }),
        payment,
      },
    ],
  };
}

/** `noneLeft`: the school's plan has nothing left for new lessons. */
export type OwnLessonShown = "noneLeft" | "ready" | "stopped" | "writing";

async function hasRoom(schoolId: string): Promise<boolean> {
  const school = await readSchoolFacts(schoolId);
  const payment = school && (await findLessonPayment({ now: new Date(), school }));

  if (!payment) {
    return false;
  }

  const full = await listFullLimits({ payment, pieces: PIECES });
  return full.length === 0;
}

/** What a teacher sees of each. One that waits for its turn gets it within minutes, which is the same to them. */
export async function listOwnLessonStates({
  lessons,
  schoolId,
}: {
  lessons: readonly Asked[];
  schoolId: string;
}): Promise<Map<string, OwnLessonShown>> {
  const read = await Promise.all(
    lessons.map(async ({ askedAt, id }) => ({
      id,
      state: getOwnLessonState({ askedAt, loaded: await loadOwnLesson(id) }),
    })),
  );

  const isAsked = read.some(({ state }) => state === "asked");
  const asked = isAsked && !(await hasRoom(schoolId)) ? "noneLeft" : "writing";

  return new Map(read.map(({ id, state }) => [id, state === "asked" ? asked : state]));
}
