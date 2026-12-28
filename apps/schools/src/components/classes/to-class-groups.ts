import "server-only";
import { showNearDay } from "@/lib/school-clock";
import { getSubjectCourse } from "@zoonk/core/schools/classes/class-shape";
import { type getClasses } from "@zoonk/core/schools/classes/get-classes";
import { readName } from "@zoonk/core/schools/places/read-name";
import { formatClockTime } from "@zoonk/utils/date-format";
import { nameSome } from "../today/name-some";
import { type ClassGroup, type ClassRow } from "./class-list";

type Answer = Awaited<ReturnType<typeof getClasses>>;
export type Classes = Extract<Answer, { data: unknown }>["data"];

const WHOLE_CLASS = 3;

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

/** What somebody teaches in a class. Whoever teaches it nearly everything has the class, and no list of subjects. */
export function nameTaught(names: readonly string[]): string | null {
  return names.length > 0 && names.length < WHOLE_CLASS ? names.join(", ") : null;
}

/** A teacher sees their classes with what they teach there. Everyone else sees every class, under its grade. */
export function toClassGroups({
  data: { classes, grades, languages, subjects, titles, today },
  language,
  nameTime,
  nobody,
  yours,
}: {
  data: Classes;
  language: string;
  /** A day and an hour, such as "today at 9:00". */
  nameTime: (time: { day: string; time: string }) => string;
  /** What a class with no teacher says. */
  nobody: string;
  /** Over someone's own classes, when the school's others are under them. */
  yours: string;
}): ClassGroup[] {
  const mine = classes.flatMap((one): ClassRow[] => {
    const { id, name, next, students } = one;
    const own = one.subjects.filter(({ isMine }) => isMine);

    return own.length === 0
      ? []
      : [
          {
            about: nameTaught(
              own.map(({ key }) => nameSubject({ key, language, languages, subjects, titles })),
            ),
            href: `/classes/${id}`,
            id,
            name,
            next:
              next &&
              today &&
              nameTime({
                day: showNearDay({ day: next.day, locale: language, today }),
                time: formatClockTime({ locale: language, time: next.starts }),
              }),
            students,
          },
        ];
  });

  const others = classes.filter((one) => !one.subjects.some(({ isMine }) => isMine));

  const byGrade = [...Map.groupBy(others, ({ gradeKeys }) => gradeKeys.join(" "))]
    .map(([key, inGrade]) => ({
      key,
      // A university has one, which tells no class from another.
      name: (grades.length > 1 ? grades : [])
        .filter((grade) => inGrade[0]?.gradeKeys.includes(grade.key))
        .map(({ name }) => readName({ language, languages, name }))
        .join(" · "),
      order: grades.findIndex((grade) => inGrade[0]?.gradeKeys.includes(grade.key)),
      rows: inGrade.map(({ id, name, students, teachers }) => ({
        about: nameSome(teachers) || nobody,
        href: `/classes/${id}`,
        id,
        name,
        next: null,
        students,
      })),
    }))
    .toSorted((a, b) => a.order - b.order);

  return [
    ...(mine.length > 0
      ? [{ key: "mine", name: byGrade.length > 0 ? yours : null, rows: mine }]
      : []),
    ...byGrade,
  ];
}
