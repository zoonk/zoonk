import { getStudentSkillPath } from "@/lib/learning-paths";
import { showPastDay } from "@/lib/school-clock";
import { getGivenPath } from "@/lib/school-paths";
import { type SeenPath } from "@zoonk/core/schools/paths/get-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { OpenLineLink } from "../look/open-line";
import { ChangePath } from "./change-path";
import { StopChain } from "./stop-chain";
import { useStopKinds } from "./stop-picture";

/** What it was made from: the work where they missed the most of it, with its questions when they have numbers. */
function useWhyWords(today: string) {
  const t = useExtracted();
  const locale = useAppLocale();
  const kinds = useStopKinds();

  function sayWhy(why: SeenPath["why"]): string | null {
    const [most] = [...Map.groupBy(why, ({ assignmentId }) => assignmentId).values()].toSorted(
      (a, b) => b.length - a.length,
    );

    const [first] = most ?? [];

    if (!most || !first) {
      return null;
    }

    const { answeredOn, kind, title } = first;
    const numbers = most.flatMap(({ number }) => number ?? []).toSorted((a, b) => a - b);

    const day = showPastDay({ day: answeredOn, locale, today });

    // A practice goes by the skill's own name, which the card already has.
    if (kind === "lesson" || kind === "practice") {
      return `${kinds[kind]}, ${day}`;
    }

    return kind === "test" && numbers.length > 0
      ? t({
          description:
            "What a student's learning path was made from: a test and the questions they missed. {questions} is a list such as 2 and 5.",
          message:
            "{title}, {count, plural, one {question {questions}} other {questions {questions}}}",
          values: {
            count: numbers.length,
            questions: new Intl.ListFormat(locale).format(numbers.map(String)),
            title,
          },
        })
      : `${title}, ${day}`;
  }

  return sayWhy;
}

/** The path a student is on, with what it came from, and the one button that changes it. */
export function StudentPath({
  addSkillId,
  path,
  student,
  today,
}: {
  /** Somebody came to put this skill on it. */
  addSkillId: string | undefined;
  path: SeenPath;
  student: { classId: string; personId: string };
  today: string;
}) {
  const sayWhy = useWhyWords(today);
  const { goal, mayChange, stops, why } = path;
  const words = sayWhy(why);

  return (
    <section
      aria-label={goal.name}
      className="bg-success/15 flex flex-col gap-4 rounded-2xl p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="pt-1.5 text-lg leading-6 font-semibold tracking-tight wrap-anywhere">
          {goal.name}
        </h2>
        {mayChange && <ChangePath path={path} skillId={addSkillId} student={student} />}
      </div>
      <StopChain
        stops={stops.map(({ assignmentId, ...stop }) => ({
          ...stop,
          href: getGivenPath(assignmentId),
          key: assignmentId,
        }))}
      />
      {words && (
        <OpenLineLink
          className="text-muted-foreground self-start text-sm"
          href={getStudentSkillPath({ personId: student.personId, skillId: goal.id })}
        >
          {words}
        </OpenLineLink>
      )}
    </section>
  );
}
