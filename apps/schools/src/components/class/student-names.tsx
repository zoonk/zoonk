import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

/** A class can share a mistake. Past these, the rest are a number. */
const MOST_NAMED = 6;

type Named = { name: { short: string } };

/** Which students something is about, by what they're called in their class. */
export function useStudentNames(): (students: readonly Named[], most?: number) => string {
  const t = useExtracted();
  const locale = useAppLocale();

  return (students, most = MOST_NAMED) => {
    const more = students.length - most;

    return new Intl.ListFormat(locale).format([
      ...students.slice(0, most).map(({ name }) => name.short),
      ...(more > 0
        ? [
            t({
              description: "Ends a list of a few names, such as “Isaac, Kira and 2 others”.",
              message: "{count, plural, one {# other} other {# others}}",
              values: { count: more },
            }),
          ]
        : []),
    ]);
  };
}

export function StudentNames({
  className,
  most,
  students,
}: {
  className?: string;
  most?: number;
  students: readonly Named[];
}) {
  const nameStudents = useStudentNames();
  return <span className={className}>{nameStudents(students, most)}</span>;
}
