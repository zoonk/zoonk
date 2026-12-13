import { AdminCheckDate } from "@/components/admin-check-date";
import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableRow } from "@/components/admin-table-row";
import { SourceKindIcon } from "@/components/source-kind-icon";
import { type ListedSource } from "@/data/sources/list-sources";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { capitalize, formatCount, formatDate } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { TableCell } from "@zoonk/ui/components/table";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";

/** What reads from the source, exams first: "2 exams · 14 learners". */
function usedBy({ examBlueprints, learnerSources }: ListedSource["_count"]): string {
  return [
    examBlueprints > 0 ? formatCount(examBlueprints, "exam") : null,
    learnerSources > 0 ? formatCount(learnerSources, "learner") : null,
  ]
    .filter(Boolean)
    .join(FACT_SEPARATOR);
}

/** Private uploads show a fixed label: their title is dropped before it reaches this row. */
export async function SourceRow({ source }: { source: ListedSource }) {
  const timeZone = await getAdminTimeZone();
  const publisher = source.title ? source.publisher : null;
  const language = languageName(source.language);

  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/sources/${source.id}`}
        icon={<SourceKindIcon kind={source.kind} />}
        note={
          publisher || language ? (
            <>
              <span className="block truncate md:hidden">{publisher || language}</span>
              <span className="hidden md:block">
                <FactSegments facts={[publisher, language]} />
              </span>
            </>
          ) : null
        }
        title={source.title ?? "Private upload"}
      />
      <TableCell>{capitalize(source.kind)}</TableCell>
      <TableCell>{formatDate(source.fetchedAt, { timeZone })}</TableCell>
      <TableCell>
        {source.validUntil ? <span className="md:hidden">Until </span> : null}
        <AdminCheckDate date={source.validUntil} emptyLabel="—" kind="valid-until" />
      </TableCell>
      <TableCell>{usedBy(source._count) || "—"}</TableCell>
    </AdminTableRow>
  );
}
