import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { loadLanguagePath } from "../../library/courses/load-language-path";
import { readSchoolLanguageLesson } from "../../library/curriculum/school-language-outline";
import { listClaimed } from "../../library/official-units/writing-rows";
import { workInSchool } from "../access/work-in-school";
import { subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { type TakenWork } from "../due/school-due";
import { type Wish } from "./claim-wishes";
import { findPayment } from "./content-payment";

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

  const { courseId, from: language, to, gradeKey, school } = found;
  const path = await loadLanguagePath(courseId);
  const first = path?.lessons[0];
  const asked = lesson ? path?.lessons.find((one) => one.id === rowId) : first;

  if ((lesson && !asked) || asked?.ready) {
    return { waitsFor: "nothing", wishes: [] };
  }

  const itemId = asked?.id ?? courseId;
  const stage = found.stage;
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
