import "server-only";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { getCourseTitles } from "../../courses/school-courses";
import { type Localized } from "../places/place-schema";
import { getSubjectCourse } from "./class-shape";

/** A course that's a class's subject goes by its title, which the place's own words don't have. */
export async function nameCourses<Subject extends { key: string; name: Localized }>(
  subjects: readonly Subject[],
): Promise<Subject[]> {
  const ids = [...new Set(subjects.flatMap(({ key }) => getSubjectCourse(key) ?? []))].toSorted();
  const titles = ids.length > 0 ? await getCourseTitles(ids) : {};

  return subjects.map((subject) => {
    const title = titles[getSubjectCourse(subject.key) ?? ""];
    return title ? { ...subject, name: { [DEFAULT_LOCALE]: title } } : subject;
  });
}

/** The same for what says one subject. */
export async function nameCourse<Seen extends { subjectKey: string; subjectName: Localized }>(
  seen: Seen,
): Promise<Seen> {
  const [named] = await nameCourses([{ key: seen.subjectKey, name: seen.subjectName }]);
  return { ...seen, subjectName: named?.name ?? seen.subjectName };
}
