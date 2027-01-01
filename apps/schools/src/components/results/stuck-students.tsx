import { StudentWall } from "@/components/look/student-wall";
import { getStudentPath } from "@/lib/school-paths";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";

export type Stuck = { className: string; name: string; personId: string };

function SeePaths({ href }: { href: string | undefined }) {
  const t = useExtracted();

  return (
    href && (
      <EnterLink className="self-start" href={href} size="lg">
        {t({
          description:
            "[button] Opens the learning paths some students could be given, to look at first.",
          message: "See the paths",
        })}
      </EnterLink>
    )
  );
}

/** By class and by name, with no number beside anybody: it's whom to help, never who's worst. */
export function StuckStudents({
  paths,
  students,
}: {
  /** Where each class's paths to this skill open, by its name. */
  paths?: ReadonlyMap<string, string>;
  students: readonly Stuck[];
}) {
  return [...Map.groupBy(students, ({ className }) => className)].map(([className, own]) => (
    <PageSection key={className}>
      <PageSectionTitle>{className}</PageSectionTitle>
      <StudentWall
        label={className}
        students={own.map(({ name, personId }) => ({
          href: getStudentPath(personId),
          name: { full: name, short: name },
          personId,
        }))}
      />
      <SeePaths href={paths?.get(className)} />
    </PageSection>
  ));
}
