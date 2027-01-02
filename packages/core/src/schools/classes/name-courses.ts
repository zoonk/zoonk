import "server-only";
import { getLanguageName } from "@zoonk/utils/languages";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { getSubjectCourses } from "../../courses/school-courses";
import { findTargetLanguage } from "../../library/curriculum/school-language-id";
import { type Localized } from "../places/place-schema";
import { readName } from "../places/read-name";
import { getSubjectCourse } from "./class-shape";

/** A language goes by its own name in whatever language somebody reads the app, and never the one its course is in. */
function nameLanguage(targetLanguage: string): Localized {
  return Object.fromEntries(
    SUPPORTED_LOCALES.map((userLanguage) => [
      userLanguage,
      getLanguageName({ targetLanguage, userLanguage }),
    ]),
  );
}

/** What the subjects that are courses are called, by the course's id. */
async function readCourseNames(
  subjectKeys: readonly string[],
): Promise<Partial<Record<string, Localized>>> {
  const ids = [...new Set(subjectKeys.flatMap((key) => getSubjectCourse(key) ?? []))].toSorted();
  const courses = ids.length > 0 ? await getSubjectCourses(ids) : [];

  return Object.fromEntries(
    ids.flatMap((id) => {
      const course = courses.find((one) => one.id === id);
      const targetLanguage = course ? course.targetLanguage : findTargetLanguage(id);

      if (targetLanguage) {
        return [[id, nameLanguage(targetLanguage)]];
      }

      return course ? [[id, { [DEFAULT_LOCALE]: course.title }]] : [];
    }),
  );
}

/** The same for a page that has one language for all of it: the school's first. */
export async function readCourseTitles({
  languages,
  subjectKeys,
}: {
  languages: string[];
  subjectKeys: readonly string[];
}): Promise<Record<string, string>> {
  const names = await readCourseNames(subjectKeys);
  const [language = DEFAULT_LOCALE] = languages;

  return Object.fromEntries(
    Object.entries(names).map(([id, name = {}]) => [id, readName({ language, languages, name })]),
  );
}

/** A course that's a class's subject goes by its own name, which the place's words don't have. */
export async function nameCourses<Subject extends { key: string; name: Localized }>(
  subjects: readonly Subject[],
): Promise<Subject[]> {
  const names = await readCourseNames(subjects.map(({ key }) => key));

  return subjects.map((subject) => ({
    ...subject,
    name: names[getSubjectCourse(subject.key) ?? ""] ?? subject.name,
  }));
}

/** The same for what each says one subject. */
export async function nameCoursesOf<Seen extends { subjectKey: string; subjectName: Localized }>(
  seen: readonly Seen[],
): Promise<Seen[]> {
  const named = await nameCourses(
    seen.map(({ subjectKey, subjectName }) => ({ key: subjectKey, name: subjectName })),
  );

  return seen.map((one, index) => ({ ...one, subjectName: named[index]?.name ?? one.subjectName }));
}

export async function nameCourse<Seen extends { subjectKey: string; subjectName: Localized }>(
  seen: Seen,
): Promise<Seen> {
  const [named = seen] = await nameCoursesOf([seen]);
  return named;
}
