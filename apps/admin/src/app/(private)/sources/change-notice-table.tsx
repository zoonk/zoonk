import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow, AdminTableRowLink } from "@/components/admin-table-row";
import { ProvenanceLine } from "@/components/provenance";
import { type AdminChangeNotice } from "@/data/sources/list-change-notices";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { examName } from "@/lib/exam-name";
import { formatDateTime } from "@/lib/format";
import { TableCell } from "@zoonk/ui/components/table";

const NOTICE_COLUMNS: AdminTableColumn[] = [
  { label: "Date" },
  { fill: true, label: "Told learners" },
  { label: "Changed fields" },
  { label: "Provenance" },
];

const SOURCE_NOTICE_COLUMNS: AdminTableColumn[] = [...NOTICE_COLUMNS, { label: "Exam" }];

export async function ChangeNoticeTable({
  emptyLabel,
  notices,
  showExam,
}: {
  emptyLabel: string;
  notices: AdminChangeNotice[];
  showExam: boolean;
}) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminTableColumns
      columns={showExam ? SOURCE_NOTICE_COLUMNS : NOTICE_COLUMNS}
      emptyLabel={emptyLabel}
      isEmpty={notices.length === 0}
    >
      {notices.map((notice) => (
        <AdminTableRow key={notice.id}>
          <TableCell className="text-muted-foreground">
            {formatDateTime(notice.createdAt, { timeZone })}
          </TableCell>
          <TableCell className="max-w-120 min-w-72 whitespace-normal">{notice.message}</TableCell>
          <TableCell className="max-w-64 font-mono text-xs whitespace-normal">
            {notice.fields.join(", ") || "—"}
          </TableCell>
          <TableCell>
            <ProvenanceLine provenance={notice} />
          </TableCell>
          {showExam ? (
            <TableCell>
              {notice.examBlueprint ? (
                <AdminTableRowLink href={`/exams/jobs/${notice.examBlueprint.id}`}>
                  {examName(notice.examBlueprint)}
                </AdminTableRowLink>
              ) : (
                "—"
              )}
            </TableCell>
          ) : null}
        </AdminTableRow>
      ))}
    </AdminTableColumns>
  );
}
