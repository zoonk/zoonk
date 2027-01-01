import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getLanguageName } from "@zoonk/utils/languages";
import { readMyLanguage } from "./read-language";
import { StudentLesson } from "./student-lesson";

export async function LanguageStudent({
  classSubjectId,
  courseId,
  name,
}: {
  classSubjectId: string;
  courseId: string;
  /** What the subject is called, where the page is about more than it. */
  name?: string;
}) {
  const [answer, userLanguage] = await Promise.all([
    readMyLanguage(classSubjectId, courseId),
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
      name={name}
      seen={answer.data}
    />
  );
}
