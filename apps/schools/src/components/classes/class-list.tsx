import { getSchoolSubject } from "@/lib/school-subject";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted, useFormatter } from "next-intl";

/** One row: a class, or for a teacher one subject of it. */
export type ClassRow = {
  href: string;
  id: string;
  /** How far through its year the subject is, from 0 to 1. Null where nobody counts it. */
  progress: number | null;
  name: string;
  students: number;
  subject: { key: string; name: string } | null;
};

export type ClassGroup = { key: string; name: string | null; rows: ClassRow[] };

function ClassLink({ row: { href, name, progress, students, subject } }: { row: ClassRow }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <ListRowLink href={href}>
      {subject && (
        <ListRowLeading>
          <SubjectGlyph subject={getSchoolSubject(subject.key)} />
        </ListRowLeading>
      )}
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {subject && <ListRowDescription>{subject.name}</ListRowDescription>}
      </ListRowContent>
      {progress !== null && (
        <span className="flex w-20 shrink-0 items-center sm:w-64">
          <Meter as="span" className="w-full">
            <MeterFill as="span" className="bg-success" share={progress} />
          </Meter>
          <span className="sr-only">
            {t({
              description:
                "For screen readers, on a class: how much of the year's curriculum was taught.",
              message: "{share} taught",
              values: { share: format.number(progress, { style: "percent" }) },
            })}
          </span>
        </span>
      )}
      <ListRowTrailing className="w-24 justify-end">
        {t("{count, plural, =0 {# students} one {# student} other {# students}}", {
          count: students,
        })}
      </ListRowTrailing>
    </ListRowLink>
  );
}

/** A teacher's classes in one list, or a school's by grade. */
export function ClassList({ groups }: { groups: readonly ClassGroup[] }) {
  return (
    <div className="flex flex-col gap-9">
      {groups.map(({ key, name, rows }) => (
        <PageSection key={key}>
          {name && <PageSectionTitle>{name}</PageSectionTitle>}
          <ListGroup>
            {rows.map((row) => (
              <ClassLink key={row.id} row={row} />
            ))}
          </ListGroup>
        </PageSection>
      ))}
    </div>
  );
}

const ROWS = ["w-10", "w-12", "w-9", "w-14"];

export function ClassListSkeleton() {
  return (
    <ListGroup aria-hidden="true">
      {ROWS.map((width) => (
        <ListRow className="items-center" key={width}>
          <ListRowContent>
            <Skeleton className={`${width} h-3.5 rounded-sm`} />
            <Skeleton className="mt-1 h-3 w-16 rounded-sm" />
          </ListRowContent>
          <Skeleton className="h-3 w-20 rounded-sm" />
        </ListRow>
      ))}
    </ListGroup>
  );
}
