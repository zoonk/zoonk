import "server-only";
import { askSchool } from "@zoonk/core/schools/access/run-school-capability";
import { seeLanguageChoice } from "@zoonk/core/schools/language/language-choice";
import { seeLanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { seeLanguageStudent, seeMyLanguage } from "@zoonk/core/schools/language/placement";

export async function readWeeks(classSubjectId: string) {
  "use cache: private";
  return askSchool(seeLanguageWeeks, { classSubjectId });
}
export async function readPlacement(classSubjectId: string, courseId: string, personId: string) {
  "use cache: private";
  return askSchool(seeLanguageStudent, { classSubjectId, courseId, personId });
}
export async function readMyLanguage(classSubjectId: string, courseId: string) {
  "use cache: private";
  return askSchool(seeMyLanguage, { classSubjectId, courseId });
}

export async function readLanguageChoice(classId: string) {
  "use cache: private";
  return askSchool(seeLanguageChoice, { classId });
}
