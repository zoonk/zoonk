import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { type LibraryLessonStep } from "@/data/lessons/get-library-lesson";
import { TableCell } from "@zoonk/ui/components/table";

const columns: AdminTableColumn[] = [
  { label: "Model", size: "text" },
  { label: "Prompt version", size: "wide" },
  { align: "right", label: "Screen format", size: "wide" },
  { align: "right", label: "Screens" },
];

type VersionRow = { contractVersion: number; model: string; promptVersion: string; rows: number };

type VersionSource = Omit<VersionRow, "rows">;

function versionKey(source: VersionSource): string {
  return [source.model, source.promptVersion, source.contractVersion].join("|");
}

function groupVersions(steps: LibraryLessonStep[]): VersionRow[] {
  const groups = Map.groupBy(steps, versionKey);

  return [...groups.values()].map((sources) => {
    const [first] = sources;

    return {
      contractVersion: first?.contractVersion ?? 0,
      model: first?.model ?? "",
      promptVersion: first?.promptVersion ?? "",
      rows: sources.length,
    };
  });
}

export function LessonVersions({ steps }: { steps: LibraryLessonStep[] }) {
  const versions = groupVersions(steps);

  return (
    <AdminSection title="Versions">
      {versions.length === 0 ? (
        <AdminSectionEmpty>No screens written yet.</AdminSectionEmpty>
      ) : (
        <AdminTableColumns columns={columns} emptyLabel="" isEmpty={false}>
          {versions.map((version) => (
            <AdminTableRow key={versionKey(version)}>
              <TableCell>{version.model}</TableCell>
              <TableCell className="text-compact font-mono">{version.promptVersion}</TableCell>
              <TableCell numeric>v{version.contractVersion}</TableCell>
              <TableCell numeric>{version.rows}</TableCell>
            </AdminTableRow>
          ))}
        </AdminTableColumns>
      )}
    </AdminSection>
  );
}
