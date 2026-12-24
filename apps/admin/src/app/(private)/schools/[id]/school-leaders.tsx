import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { StateMark } from "@/components/state-mark";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { TableCell } from "@zoonk/ui/components/table";
import { InviteButton, type ToInvite } from "./invite-sheet";

const COLUMNS = [
  { label: "Place", twoLines: true },
  { label: "Who runs it", size: "text" as const },
  { label: "State", size: "text" as const },
  { align: "right" as const, label: "", size: "wide" as const },
];

type Leader = SchoolCustomerDetail["leaders"][number];

/** The town's own office first, then each of its schools. A school alone is its own list of one. */
function listPlaces({ school, schools }: SchoolCustomerDetail) {
  return [{ id: school.id, name: school.name }, ...schools];
}

/** Whoever is in, or the last one we invited. */
function findLeader(leaders: readonly Leader[], schoolId: string): Leader | null {
  const here = leaders.filter((leader) => leader.schoolId === schoolId);
  return here.find(({ isIn }) => isIn) ?? here.find(({ until }) => until) ?? here.at(-1) ?? null;
}

/** Everyone still to come in, with what we know of each. */
export function listToInvite(customer: SchoolCustomerDetail): ToInvite[] {
  const { contracts, currentId, joins, leaders, school } = customer;
  const contact = contracts.find(({ id }) => id === currentId);

  return listPlaces(customer).flatMap(({ id, name }) => {
    const leader = findLeader(leaders, id);
    const asked = joins.find((join) => join.school.id === id);
    const signed = id === school.id ? contact : undefined;

    return leader?.isIn
      ? []
      : [
          {
            email: leader?.email ?? asked?.email ?? signed?.contactEmail ?? "",
            name: leader?.name ?? asked?.name ?? signed?.contactName ?? "",
            place: { id, name },
          },
        ];
  });
}

function LeaderState({ leader, timeZone }: { leader: Leader | null; timeZone: string }) {
  if (!leader) {
    return <StateMark state="paused">Nobody yet</StateMark>;
  }

  if (leader.isIn) {
    return <StateMark state="approved">In</StateMark>;
  }

  return leader.until ? (
    <StateMark state="pending">Invited until {formatDate(leader.until, { timeZone })}</StateMark>
  ) : (
    <StateMark state="incomplete">Invitation ended</StateMark>
  );
}

/** Who runs each place, and whether they got in. We invite the first one, who invites the rest. */
export async function SchoolLeaders({ customer }: { customer: SchoolCustomerDetail }) {
  const timeZone = await getAdminTimeZone();
  const toInvite = listToInvite(customer);
  const places = listPlaces(customer);

  const nobody = toInvite.filter(
    ({ place }) => !customer.leaders.some(({ schoolId }) => schoolId === place.id),
  );

  return (
    <div className="flex flex-col gap-4">
      {places.length > 1 && nobody.length > 1 && (
        <div>
          <InviteButton people={nobody} size="bar">
            Invite {nobody.length}
          </InviteButton>
        </div>
      )}

      <AdminTableColumns columns={COLUMNS} emptyLabel="" isEmpty={false}>
        {places.map(({ id, name }) => {
          const leader = findLeader(customer.leaders, id);
          const own = toInvite.filter(({ place }) => place.id === id);

          return (
            <AdminTableRow key={id}>
              <TableCell>
                <span className="font-medium">{name}</span>
              </TableCell>
              <TableCell>{leader?.name}</TableCell>
              <TableCell>
                <LeaderState leader={leader} timeZone={timeZone} />
              </TableCell>
              <TableCell className="text-right">
                {own.length > 0 && (
                  <InviteButton people={own} size="sm" variant="outline">
                    {leader ? "Send it again" : "Invite"}
                  </InviteButton>
                )}
              </TableCell>
            </AdminTableRow>
          );
        })}
      </AdminTableColumns>
    </div>
  );
}
