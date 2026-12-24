import { AdminNameCell } from "@/components/admin-name-cell";
import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminTabs } from "@/components/admin-tabs";
import { formatMoney, payHowLabel } from "@/components/contracts/contract-words";
import { AdminPagination } from "@/components/pagination";
import { listTeams } from "@/data/teams/teams";
import { buildAdminHref } from "@/lib/admin-href";
import { countryName } from "@/lib/country-name";
import { formatDay } from "@/lib/format";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { readEnumQueryParam } from "@/lib/query-param";
import { type ListedTeamsCustomer } from "@zoonk/core/teams/staff/customer-row";
import { TEAMS_VIEWS, type TeamsView } from "@zoonk/core/teams/staff/list-teams-customers";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { TableCell } from "@zoonk/ui/components/table";
import { Building2Icon } from "lucide-react";
import { TeamState } from "./team-state";

const COLUMNS: AdminTableColumn[] = [
  { label: "Name", twoLines: true },
  { align: "right", label: "People", phone: "hide", size: "narrow" },
  { align: "right", label: "Learned", phone: "hide", size: "narrow" },
  { align: "right", label: "This month", phone: "hide" },
  { label: "Pays by", phone: "hide", size: "wide" },
  { label: "Until", phone: "hide" },
  { label: "State", phone: "fact", size: "text" },
];

const VIEW_LABELS: Record<TeamsView, string> = {
  active: "Active",
  all: "All",
  alone: "Alone",
  ended: "Ended",
  todo: "To do",
};

type SearchParams = PageProps<"/teams">["searchParams"];

/** What waits for us, unless somebody is looking for one by name. */
function readView(params: Awaited<SearchParams>): TeamsView {
  return (
    readEnumQueryParam({ allowed: TEAMS_VIEWS, value: params.view }) ??
    (params.search ? "all" : "todo")
  );
}

export async function TeamViews({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { search } = parseSearchParams(params);
  const current = readView(params);
  const { toDo } = await listTeams({ limit: 1, offset: 0, view: "todo" });

  return (
    <AdminTabs
      label="Teams"
      options={TEAMS_VIEWS.map((view) => ({
        count: view === "todo" ? toDo : undefined,
        href: buildAdminHref({ params: { search, view }, path: "/teams" }),
        isActive: view === current,
        label: VIEW_LABELS[view],
      }))}
    />
  );
}

function TeamRow({ customer }: { customer: ListedTeamsCustomer }) {
  const { color, country, endsOn, id, learned, logo, month, name, needs, payHow, people, stage } =
    customer;

  return (
    <AdminTableRow className="md:[&>td:not(:first-child)]:text-muted-foreground">
      <AdminNameCell
        href={`/teams/${id}`}
        icon={
          country ? (
            <CompanyMark className="size-5" color={color} logo={logo} name={name} />
          ) : (
            <Building2Icon aria-hidden="true" className="size-5!" />
          )
        }
        note={country ? countryName(country) : "Not here yet"}
        title={name}
      />
      <TableCell numeric>{country && people.toLocaleString("en")}</TableCell>
      <TableCell numeric>{learned > 0 && learned.toLocaleString("en")}</TableCell>
      <TableCell numeric>{month && formatMoney(month.cents, month.currency)}</TableCell>
      <TableCell>{payHowLabel(payHow)}</TableCell>
      <TableCell>{endsOn && formatDay(endsOn)}</TableCell>
      <TableCell>
        <TeamState needs={needs} stage={stage} />
      </TableCell>
    </AdminTableRow>
  );
}

export async function TeamList({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { limit, page, search } = parseSearchParams(params);
  const view = readView(params);

  const {
    customers,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listTeams({ limit, offset, search, view }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={COLUMNS}
        emptyLabel={
          view === "todo" && !search
            ? "Nothing waits for us."
            : emptyListLabel({ noun: "companies", search })
        }
        isEmpty={customers.length === 0}
      >
        {customers.map((customer) => (
          <TeamRow customer={customer} key={customer.id} />
        ))}
      </AdminTableColumns>
      <AdminPagination
        basePath="/teams"
        limit={limit}
        page={shownPage}
        queryParams={{ view }}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function TeamListSkeleton() {
  return <AdminTableColumnsSkeleton columns={COLUMNS} />;
}
