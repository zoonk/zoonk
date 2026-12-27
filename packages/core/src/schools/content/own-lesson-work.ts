import "server-only";
import { type OwnLesson } from "@zoonk/db";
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
import { readContentState } from "./content-state";

/** A lesson is as long as its topic, whatever the class's hour. */
const LESSON_MINUTES = 10;

/** `asked`: nobody has it yet. `stopped`: it failed for good, and whoever teaches it may ask again. */
type OwnLessonState = "asked" | "ready" | "stopped" | "writing";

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
}: Pick<OwnLesson, "askedAt"> & { loaded: Loaded }): OwnLessonState {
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

type Piece = "lessons" | "ownLesson" | "topicLesson";

type Asked = Pick<
  OwnLesson,
  "askedAt" | "id" | "isShared" | "itemId" | "language" | "lessonId" | "stage"
>;

/** What has to be written for it, and how far that is. Null when it's gone. */
async function readAskedLesson({
  askedAt,
  id,
  isShared,
  itemId,
  language,
  lessonId,
  stage,
}: Asked) {
  const single = isShared ? lessonId : id;

  if (single) {
    const loaded = await loadOwnLesson(single);

    return (
      loaded && {
        isAgain: loaded.row !== null,
        itemId: single,
        language: loaded.language,
        piece: isShared ? ("topicLesson" as const) : ("ownLesson" as const),
        stage: loaded.stage,
        state: getOwnLessonState({ askedAt, loaded }),
      }
    );
  }

  if (!itemId || !language) {
    return null;
  }

  const states = await readContentState({ itemIds: [itemId], language, stage });
  const written = states.get(itemId)?.lessons ?? "none";

  return {
    isAgain: false,
    itemId,
    language,
    piece: "lessons" as const,
    stage,
    state: ({ none: "asked", stopped: "stopped", writing: "writing", written: "ready" } as const)[
      written
    ],
  };
}

/** Lessons are for a plan that has them, a school's own too. */
async function findLessonPayment({
  now,
  piece,
  school,
}: {
  now: Date;
  piece: Piece;
  school: Pick<SchoolFacts, "id" | "plan">;
}): Promise<ContentPayment | null> {
  return hasLessons(school.plan)
    ? findPayment({ now, piece: piece === "ownLesson" ? piece : undefined, school })
    : null;
}

/** What one topic a teacher asked for from their own file still needs. */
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

  const asked = found?.own && (await readAskedLesson(found.own));

  if (!found?.own || !asked) {
    return { waitsFor: "nothing", wishes: [] };
  }

  const { isAgain, itemId, language, piece, stage, state } = asked;

  if (state !== "asked") {
    return { waitsFor: state === "writing" ? "turn" : "nothing", wishes: [] };
  }

  const payment = await findLessonPayment({ now, piece, school: found.school });

  if (!payment) {
    return { waitsFor: "money", wishes: [] };
  }

  const { gradeKey, subjectKey } = found.own;

  return {
    waitsFor: "turn",
    wishes: [
      {
        canWait: false,
        items: [
          {
            gradeKey,
            isAgain,
            itemId,
            language,
            minutes: LESSON_MINUTES,
            pieces: [piece],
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

async function hasRoom({ piece, school }: { piece: Piece; school: SchoolFacts }): Promise<boolean> {
  const payment = await findLessonPayment({ now: new Date(), piece, school });
  return payment !== null && (await listFullLimits({ payment, pieces: [piece] })).length === 0;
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
    lessons.map(async (lesson) => ({ asked: await readAskedLesson(lesson), id: lesson.id })),
  );

  const waiting = [
    ...new Set(read.flatMap(({ asked }) => (asked?.state === "asked" ? [asked.piece] : []))),
  ];

  const school = waiting.length > 0 ? await readSchoolFacts(schoolId) : null;

  const rooms = new Map(
    await Promise.all(
      waiting.map(
        async (piece) => [piece, school !== null && (await hasRoom({ piece, school }))] as const,
      ),
    ),
  );

  return new Map(
    read.map(({ asked, id }) => {
      if (asked?.state === "asked") {
        return [id, rooms.get(asked.piece) ? "writing" : "noneLeft"];
      }

      return [id, asked?.state ?? "stopped"];
    }),
  );
}
