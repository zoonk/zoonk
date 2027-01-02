import "server-only";
import { askSchool } from "../access/run-school-capability";
import { seeMyLanguage } from "./placement";

/** Where a student is in a language, which both its topics and its practice start from. */
export async function getMyLanguage({
  classSubjectId,
  courseId,
}: {
  classSubjectId: string;
  courseId: string;
}) {
  "use cache: private";

  return askSchool(seeMyLanguage, { classSubjectId, courseId });
}
