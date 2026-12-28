import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";

type Named = Pick<
  TodayMeeting,
  "classId" | "className" | "languages" | "subjectKey" | "subjectName"
>;

/**
 * What tells one lesson of a teacher's from another: its class where they have several, and its subject where they
 * have several. With one of each, the class.
 */
export function nameLessons({
  all,
  language,
}: {
  /** Everything this teacher has. */
  all: readonly Pick<Named, "classId" | "subjectKey">[];
  language: string;
}) {
  const classes = new Set(all.map(({ classId }) => classId)).size;
  const subjects = new Set(all.flatMap(({ subjectKey }) => subjectKey ?? [])).size;

  return ({ className, languages, subjectName }: Named): string => {
    const subject =
      subjects > 1 && subjectName && readName({ language, languages, name: subjectName });

    return [(classes > 1 || !subject) && className, subject].filter(Boolean).join(" · ");
  };
}
