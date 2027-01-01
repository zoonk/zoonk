import { StudentTiles } from "@/components/look/student-tiles";
import { getStudentPath } from "@/lib/school-paths";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";

const NO_ALERTS: readonly string[] = [];

export type Stuck = { className: string; name: string; personId: string };

function FindPractice({ href }: { href: string | undefined }) {
  const t = useExtracted();

  return (
    href && (
      <EnterLink className="self-start" href={href} size="lg">
        {t({
          description:
            "[button] Opens the practice there is on one skill, for the students of a class who need it.",
          message: "Find them practice",
        })}
      </EnterLink>
    )
  );
}

/** By class and by name, with no number beside anybody: it's whom to help, never who's worst. */
export function StuckStudents({
  practice,
  students,
}: {
  /** Where each class's practice opens, by its name. */
  practice?: ReadonlyMap<string, string>;
  students: readonly Stuck[];
}) {
  return [...Map.groupBy(students, ({ className }) => className)].map(([className, own]) => (
    <PageSection key={className}>
      <PageSectionTitle>{className}</PageSectionTitle>
      <StudentTiles
        label={className}
        students={own.map(({ name, personId }) => ({
          alerts: NO_ALERTS,
          href: getStudentPath(personId),
          name: { full: name, short: name },
          personId,
        }))}
      />
      <FindPractice href={practice?.get(className)} />
    </PageSection>
  ));
}
