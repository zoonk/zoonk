import "server-only";
import { getSubjectCourse } from "@zoonk/core/schools/classes/class-shape";
import { readName } from "@zoonk/core/schools/places/read-name";

/** What a subject is called: the place's own word, or the title of a course the class took. */
export function nameSubject({
  key,
  language,
  languages,
  subjects,
  titles,
}: {
  key: string;
  language: string;
  languages: string[];
  subjects: readonly { key: string; name: Record<string, string> }[];
  titles: Record<string, string>;
}): string {
  const course = getSubjectCourse(key);
  const name = subjects.find((subject) => subject.key === key)?.name;
  return (course && titles[course]) || (name ? readName({ language, languages, name }) : key);
}
