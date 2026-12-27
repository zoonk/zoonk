import { AdminSection } from "@/components/admin-section";
import { type AdminTableColumn, AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { listItemGrades } from "@/data/items/list-item-grades";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { readSharedGrade } from "@zoonk/core/learner/shared-grade-schema";
import { TableCell } from "@zoonk/ui/components/table";

const columns: AdminTableColumn[] = [
  { label: "Typed answer", size: "text" },
  { label: "Graded" },
  { fill: true, label: "What we tell the learner" },
  { align: "right", label: "Written" },
];

export async function ItemGrades({ itemId }: { itemId: string }) {
  const [timeZone, grades] = await Promise.all([getAdminTimeZone(), listItemGrades(itemId)]);

  return (
    <AdminSection title="Grades reused for the same answer">
      <AdminTableColumns
        columns={columns}
        emptyLabel="No typed answer has a saved grade yet."
        isEmpty={grades.length === 0}
      >
        {grades.map((row) => {
          const grade = readSharedGrade(row.grade);

          return (
            <AdminTableRow key={row.id}>
              <TableCell className="text-foreground whitespace-normal">{row.answer}</TableCell>
              <TableCell>{grade && (grade.isCorrect ? "Right" : "Wrong")}</TableCell>
              <TableCell className="whitespace-normal">{grade?.feedback}</TableCell>
              <TableCell>{formatDate(row.createdAt, { timeZone })}</TableCell>
            </AdminTableRow>
          );
        })}
      </AdminTableColumns>
    </AdminSection>
  );
}
