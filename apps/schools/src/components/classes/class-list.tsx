import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { NamesSkeleton } from "../student-app/list-skeleton";

export type ClassRow = {
  /** What a teacher has there, or for whoever runs the school, who teaches it. */
  about: string | null;
  href: string;
  id: string;
  name: string;
  /** When its teacher has it next. */
  next: string | null;
  students: number;
};

export type ClassGroup = { key: string; name: string | null; rows: ClassRow[] };

function ClassLink({ row: { about, href, name, next, students } }: { row: ClassRow }) {
  const t = useExtracted();

  const size = t("{count, plural, =0 {# students} one {# student} other {# students}}", {
    count: students,
  });

  return (
    <ListRowLink href={href}>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        <ListRowDescription>{[about, size].filter(Boolean).join(" · ")}</ListRowDescription>
      </ListRowContent>
      {next && (
        <ListRowTrailing className="font-sans">
          <span className="block first-letter:uppercase">{next}</span>
        </ListRowTrailing>
      )}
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
  return <NamesSkeleton detail={<Skeleton className="mt-1 h-3 w-16 rounded-sm" />} widths={ROWS} />;
}
