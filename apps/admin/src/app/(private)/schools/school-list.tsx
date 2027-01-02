import { AdminNameCell } from "@/components/admin-name-cell";
import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { AdminTabs } from "@/components/admin-tabs";
import { payHowLabel, planLabel } from "@/components/contracts/contract-words";
import { AdminPagination } from "@/components/pagination";
import { listSchools } from "@/data/schools/schools";
import { buildAdminHref } from "@/lib/admin-href";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatCount, formatDay } from "@/lib/format";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { readEnumQueryParam } from "@/lib/query-param";
import { type SchoolCustomer } from "@zoonk/core/schools/staff/customer-row";
import { CUSTOMER_VIEWS, type CustomerView } from "@zoonk/core/schools/staff/list-customers";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { TableCell } from "@zoonk/ui/components/table";
import { SchoolIcon } from "lucide-react";
import { SchoolState } from "./school-state";
import { countryOf } from "./school-words";

const COLUMNS: AdminTableColumn[] = [
  { label: "Name", twoLines: true },
  { label: "Plan", phone: "hide", size: "wide" },
  { align: "right", label: "Students", phone: "hide", size: "narrow" },
  { label: "Pays by", phone: "hide", size: "wide" },
  { label: "Until", phone: "hide" },
  { label: "State", phone: "fact", size: "text" },
];

const VIEW_LABELS: Record<CustomerView, string> = {
  active: "Active",
  all: "All",
  ended: "Ended",
  todo: "To do",
  trial: "Trial",
};

const EMPTY_LABELS: Partial<Record<CustomerView, string>> = { todo: "Nothing waits for us." };

type SearchParams = PageProps<"/schools">["searchParams"];

/** What waits for us, unless somebody is looking for one by name. */
function readView(params: Awaited<SearchParams>): CustomerView {
  return (
    readEnumQueryParam({ allowed: CUSTOMER_VIEWS, value: params.view }) ??
    (params.search ? "all" : "todo")
  );
}

export async function SchoolViews({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { search } = parseSearchParams(params);
  const current = readView(params);
  const { toDo } = await listSchools({ limit: 1, offset: 0, view: "todo" });

  return (
    <AdminTabs
      label="Schools"
      options={CUSTOMER_VIEWS.map((view) => ({
        count: view === "todo" ? toDo : undefined,
        href: buildAdminHref({ params: { search, view }, path: "/schools" }),
        isActive: view === current,
        label: VIEW_LABELS[view],
      }))}
    />
  );
}

function describeWhere({ kind, place, schoolCount, town }: SchoolCustomer): string {
  if (!place) {
    return "Not here yet";
  }

  return [
    kind === "network" ? null : town,
    countryOf(place),
    kind === "network" && formatCount(schoolCount, "school"),
  ]
    .filter(Boolean)
    .join(", ");
}

function SchoolRow({ customer, timeZone }: { customer: SchoolCustomer; timeZone: string }) {
  const { color, crestUrl, endsOn, id, name, needs, payHow, plan, stage, students } = customer;

  return (
    <AdminTableRow className="md:[&>td:not(:first-child)]:text-muted-foreground">
      <AdminNameCell
        href={`/schools/${id}`}
        icon={
          customer.kind ? (
            <CompanyMark className="size-5" color={color} logo={crestUrl} name={name} />
          ) : (
            <SchoolIcon aria-hidden="true" className="size-5!" />
          )
        }
        note={describeWhere(customer)}
        title={name}
      />
      <TableCell>{stage === "trial" ? "Trial" : planLabel(plan)}</TableCell>
      <TableCell numeric>{students?.toLocaleString("en")}</TableCell>
      <TableCell>{payHowLabel(payHow)}</TableCell>
      <TableCell>{endsOn && formatDay(endsOn)}</TableCell>
      <TableCell>
        <SchoolState needs={needs} stage={stage} timeZone={timeZone} />
      </TableCell>
    </AdminTableRow>
  );
}

export async function SchoolList({ searchParams }: { searchParams: SearchParams }) {
  const [timeZone, params] = await Promise.all([getAdminTimeZone(), searchParams]);
  const { limit, page, search } = parseSearchParams(params);
  const view = readView(params);

  // copied-on-purpose: each list reads and draws customers of its own.
  const {
    customers,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listSchools({ limit, offset, search, view }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={COLUMNS}
        emptyLabel={(!search && EMPTY_LABELS[view]) || emptyListLabel({ noun: "schools", search })}
        isEmpty={customers.length === 0}
      >
        {customers.map((customer) => (
          <SchoolRow customer={customer} key={customer.id} timeZone={timeZone} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/schools"
        limit={limit}
        page={shownPage}
        queryParams={{ view }}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function SchoolListSkeleton() {
  return <AdminTableColumnsSkeleton columns={COLUMNS} />;
}
