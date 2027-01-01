import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { toStableId } from "../../_utils/stable-id";
import { loadLevelTestBank } from "../../language/level-test/_utils/level-test-bank";
import {
  loadLanguagePath,
  readSchoolLanguageLesson,
} from "../../library/courses/load-language-path";
import { listClaimed } from "../../library/official-units/writing-rows";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { type TakenWork } from "../due/school-due";
import { type Wish } from "./claim-wishes";
import { findPayment } from "./content-payment";

type Answer = { waitsFor: "turn" | "money" | "nothing"; wishes: Wish[] };

const NOTHING: Answer = { waitsFor: "nothing", wishes: [] };

const MOST_HELD = 3;

function isToday(endedAt: Date | null, now: Date): boolean {
  return endedAt !== null && now.getTime() - endedAt.getTime() < MS_PER_DAY;
}

type Taught = {
  asksForCheck: boolean;
  courseId: string;
  gradeKey: string;
  language: string;
  school: SchoolFacts;
  stage: "youngTeens" | null;
  targetLanguage: string;
};

type Asked = { now: Date; taught: Taught };

/** One piece, or what it waits for when somebody has it or there's no plan to pay for it. */
async function wishFor({
  itemId,
  minutes,
  now,
  piece,
  stage,
  taught: { gradeKey, language, school, targetLanguage },
}: Asked & {
  itemId: string;
  minutes: number;
  piece: "languageLesson" | "levelTest";
  stage: "youngTeens" | null;
}): Promise<Answer> {
  const [claim] = await listClaimed({ itemIds: [itemId], language, stage });

  if (claim) {
    return { ...NOTHING, waitsFor: claim.state === "writing" ? "turn" : "nothing" };
  }

  const payment = await findPayment({ now, school });

  if (!payment) {
    return { ...NOTHING, waitsFor: "money" };
  }

  return {
    waitsFor: "turn",
    wishes: [
      {
        canWait: false,
        items: [
          {
            gradeKey,
            itemId,
            language,
            minutes,
            pieces: [piece],
            stage,
            subjectKey: targetLanguage,
          },
        ],
        neededOn: getIsoDay({ now, timeZone: "UTC" }),
        payment,
      },
    ],
  };
}

/** The course's outline, or the first of its lessons from this one on that nobody wrote. */
async function wishForLesson({
  lessonId,
  ...asked
}: Asked & { lessonId: string | null }): Promise<Answer> {
  const {
    now,
    taught: { courseId, language, stage },
  } = asked;

  const lessons = (await loadLanguagePath(courseId))?.lessons ?? [];
  const from = lessonId ? lessons.findIndex((one) => one.id === lessonId) : 0;
  // What our checks held back is passed over, so this asks for whatever comes after it.
  const index = from < 0 ? -1 : lessons.findIndex((one, at) => at >= from && !one.isHeld);
  const lesson = lessons[index];

  if (((lessonId || lessons.length > 0) && !lesson) || lesson?.ready) {
    return NOTHING;
  }

  const before = lessons.slice(Math.max(0, index - MOST_HELD), Math.max(0, index));
  const held = await listClaimed({ itemIds: before.map(({ id }) => id), language, stage });
  const lately = held.filter(({ endedAt, state }) => state === "stopped" && isToday(endedAt, now));

  // So many in a row is something of ours that's broken, and would take the whole course with it. It looks again tomorrow.
  if (lately.length === MOST_HELD) {
    return { ...NOTHING, waitsFor: "money" };
  }

  return wishFor({
    ...asked,
    itemId: lesson?.id ?? courseId,
    minutes: lesson?.minutes ?? 0,
    piece: "languageLesson",
    stage,
  });
}

/** The check's questions, which every school and the app share, for the first class that asks for a pair without them. */
async function wishForLevelTest(asked: Asked): Promise<Answer> {
  const { language, targetLanguage } = asked.taught;
  const bank = await loadLevelTestBank({ language, targetLanguage });

  if (bank.status === "ready") {
    return NOTHING;
  }

  const itemId = toStableId("levelTest", language, targetLanguage);
  const answer = await wishFor({ ...asked, itemId, minutes: 0, piece: "levelTest", stage: null });

  // The app may be writing them for somebody of its own.
  return bank.startedAt && answer.wishes.length > 0 ? { ...NOTHING, waitsFor: "turn" } : answer;
}

export async function wishForLanguage({
  now,
  work: { schoolId, rowId },
}: {
  now: Date;
  work: TakenWork;
}): Promise<Answer> {
  const lesson = await readSchoolLanguageLesson(rowId);

  const taught = await workInSchool(schoolId, async ({ db, school }): Promise<Taught | null> => {
    const subject = await db.query.classSubjects.findFirst({
      columns: { grades: true, subjectKey: true },
      where: {
        ...(lesson ? { subjectKey: toCourseSubject(lesson.courseId) } : { id: rowId }),
        schoolClass: { year: { state: { ne: "closed" } } },
      },
    });

    const grade =
      subject && subjectGradesSchema.parse(subject.grades).find((entry) => entry.language);

    if (
      !grade?.language ||
      !grade.course ||
      subject?.subjectKey !== toCourseSubject(grade.course)
    ) {
      return null;
    }

    const { check, from, stage, to } = grade.language;

    return {
      asksForCheck: check && !lesson,
      courseId: grade.course,
      gradeKey: grade.grade,
      language: from,
      school,
      stage,
      targetLanguage: to,
    };
  });

  if (!taught) {
    return NOTHING;
  }

  const answers = [
    await wishForLesson({ lessonId: lesson ? rowId : null, now, taught }),
    taught.asksForCheck ? await wishForLevelTest({ now, taught }) : NOTHING,
  ];

  const waits = new Set(answers.map(({ waitsFor }) => waitsFor));

  return {
    waitsFor: (["turn", "money"] as const).find((wait) => waits.has(wait)) ?? "nothing",
    wishes: answers.flatMap(({ wishes }) => wishes),
  };
}
