import "server-only";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { getCourseTitles } from "../../courses/school-courses";
import { type Localized } from "../places/place-schema";
import { getSubjectCourse } from "./class-shape";

/** The titles of the subjects that are courses, by the course's id. */
export async function readCourseTitles(
  subjectKeys: readonly string[],
): Promise<Record<string, string>> {
  const ids = [...new Set(subjectKeys.flatMap((key) => getSubjectCourse(key) ?? []))].toSorted();
  return ids.length > 0 ? getCourseTitles(ids) : {};
}

/** A course that's a class's subject goes by its title, which the place's own words don't have. */
export async function nameCourses<Subject extends { key: string; name: Localized }>(
  subjects: readonly Subject[],
): Promise<Subject[]> {
  const titles = await readCourseTitles(subjects.map(({ key }) => key));

  return subjects.map((subject) => {
    const title = titles[getSubjectCourse(subject.key) ?? ""];
    return title ? { ...subject, name: { [DEFAULT_LOCALE]: title } } : subject;
  });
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
