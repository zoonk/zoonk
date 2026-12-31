import { StudentTiles } from "@/components/look/face-wall";
import { getStudentPath } from "@/lib/school-paths";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";

const NO_ALERTS: readonly string[] = [];

export type Stuck = { className: string; name: string; personId: string };

/** By class and by name, with no number beside anybody: it's whom to help, never who's worst. */
export function StuckStudents({
  action,
  students,
}: {
  /** What to do for one class's, under its students. */
  action?: (className: string) => React.ReactNode;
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
      {action?.(className)}
    </PageSection>
  ));
}
