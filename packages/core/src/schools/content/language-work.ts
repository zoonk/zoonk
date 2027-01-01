import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import {
  loadLanguagePath,
  readSchoolLanguageLesson,
} from "../../library/courses/load-language-path";
import { listClaimed } from "../../library/official-units/writing-rows";
import { workInSchool } from "../access/work-in-school";
import { subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { type TakenWork } from "../due/school-due";
import { type Wish } from "./claim-wishes";
import { findPayment } from "./content-payment";

const MOST_HELD = 3;

function isToday(endedAt: Date | null, now: Date): boolean {
  return endedAt !== null && now.getTime() - endedAt.getTime() < MS_PER_DAY;
}

export async function wishForLanguage({
  now,
  work: { schoolId, rowId },
}: {
  now: Date;
  work: TakenWork;
}): Promise<{ waitsFor: "turn" | "money" | "nothing"; wishes: Wish[] }> {
  const lesson = await readSchoolLanguageLesson(rowId);

  const found = await workInSchool(schoolId, async ({ db, school }) => {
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

    return { courseId: grade.course, gradeKey: grade.grade, school, ...grade.language };
  });

  if (!found) {
    return { waitsFor: "nothing", wishes: [] };
  }

  const { courseId, from: language, to, gradeKey, school, stage } = found;
  const lessons = (await loadLanguagePath(courseId))?.lessons ?? [];
  const from = lesson ? lessons.findIndex((one) => one.id === rowId) : 0;
  // What our checks held back is passed over, so this asks for whatever comes after it.
  const index = from < 0 ? -1 : lessons.findIndex((one, at) => at >= from && !one.isHeld);
  const asked = lessons[index];

  if (((lesson || lessons.length > 0) && !asked) || asked?.ready) {
    return { waitsFor: "nothing", wishes: [] };
  }

  const before = lessons.slice(Math.max(0, index - MOST_HELD), Math.max(0, index));
  const held = await listClaimed({ itemIds: before.map(({ id }) => id), language, stage });
  const lately = held.filter(({ endedAt, state }) => state === "stopped" && isToday(endedAt, now));

  // So many in a row is something of ours that's broken, and would take the whole course with it. It looks again tomorrow.
  if (lately.length === MOST_HELD) {
    return { waitsFor: "money", wishes: [] };
  }

  const itemId = asked?.id ?? courseId;
  const [claim] = await listClaimed({ itemIds: [itemId], language, stage });

  if (claim) {
    return { waitsFor: claim.state === "writing" ? "turn" : "nothing", wishes: [] };
  }

  const payment = await findPayment({ now, school });

  if (!payment) {
    return { waitsFor: "money", wishes: [] };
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
            minutes: asked?.minutes ?? 0,
            pieces: ["languageLesson"],
            stage,
            subjectKey: to,
          },
        ],
        neededOn: getIsoDay({ now, timeZone: "UTC" }),
        payment,
      },
    ],
  };
}
