import "server-only";
import { type FileClass } from "@/components/library/use-own-lessons";
import { getFileClasses } from "@zoonk/core/schools/library/get-library";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";

/** The classes somebody may have lessons made for, as they call them. Empty for whoever may not. */
export async function listFileClasses({
  classSubjectId,
  schoolId,
}: {
  /** Only this one, for whoever came from a class. */
  classSubjectId?: string;
  schoolId: string;
}): Promise<FileClass[]> {
  const [answer, language] = await Promise.all([getFileClasses({ schoolId }), getAppLocale()]);

  if (answer.status !== "ready") {
    return [];
  }

  const { classes: all, languages } = answer.data;

  const classes = classSubjectId ? all.filter((one) => one.classSubjectId === classSubjectId) : all;

  const read = (name: Record<string, string>) => readName({ language, languages, name });

  return classes.map(
    ({
      classId,
      className,
      classSubjectId: id,
      gradeKey,
      gradeName,
      isOneOfSeveral,
      subjectName,
    }) => {
      const isShared = all.filter((one) => one.classId === classId).length > 1;
      const grade = isOneOfSeveral ? [read(gradeName)] : [];

      return {
        classSubjectId: id,
        gradeKey,
        name: [className, ...(isShared ? [read(subjectName), ...grade] : [])].join(", "),
      };
    },
  );
}
