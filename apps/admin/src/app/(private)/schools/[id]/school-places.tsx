import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow, AdminTableRowLink } from "@/components/admin-table-row";
import { StateMark } from "@/components/state-mark";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { TableCell } from "@zoonk/ui/components/table";

const COLUMNS = [
  { label: "School" },
  { align: "right" as const, label: "Students" },
  { label: "Plan", size: "wide" as const },
  { label: "Records", size: "wide" as const },
];

/** A network's schools. One that joins later is in too, unless the contract names which it covers. */
export function SchoolPlaces({
  customer: { contracts, currentId, schools },
}: {
  customer: SchoolCustomerDetail;
}) {
  const current = contracts.find(({ id }) => id === currentId);
  const isRunning = current?.stage === "active" || current?.stage === "trial";

  const isCovered = (id: string) =>
    isRunning && (current.coveredIds.length === 0 || current.coveredIds.includes(id));

  return (
    <AdminTableColumns
      columns={COLUMNS}
      emptyLabel="No schools yet."
      isEmpty={schools.length === 0}
    >
      {schools.map(({ id, isConfirmed, name, students }) => (
        <AdminTableRow key={id}>
          <TableCell>
            <AdminTableRowLink className="font-medium" href={`/schools/${id}`} prefetch>
              {name}
            </AdminTableRowLink>
          </TableCell>
          <TableCell numeric>{students?.toLocaleString("en") ?? "—"}</TableCell>
          <TableCell>
            {isCovered(id) ? (
              <StateMark state="active">Open</StateMark>
            ) : (
              <StateMark state="paused">Not in it</StateMark>
            )}
          </TableCell>
          <TableCell>
            {isConfirmed ? (
              <StateMark state="approved">Confirmed</StateMark>
            ) : (
              <StateMark state="pending">Practice space</StateMark>
            )}
          </TableCell>
        </AdminTableRow>
      ))}
    </AdminTableColumns>
  );
}
