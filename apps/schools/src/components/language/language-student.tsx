import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { seeMyLanguage } from "@zoonk/core/schools/language/placement";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getLanguageName } from "@zoonk/utils/languages";
import { StudentLesson } from "./student-lesson";

export async function LanguageStudent({
  classSubjectId,
  courseId,
}: {
  classSubjectId: string;
  courseId: string;
}) {
  const [answer, userLanguage] = await Promise.all([
    askSchoolNow(seeMyLanguage, { classSubjectId, courseId }),
    getAppLocale(),
  ]);

  if (answer.status !== "ready") {
    return null;
  }

  const { targetLanguage } = answer.data;

  return (
    <StudentLesson
      classSubjectId={classSubjectId}
      courseId={courseId}
      language={getLanguageName({ targetLanguage, userLanguage })}
      seen={answer.data}
    />
  );
}
