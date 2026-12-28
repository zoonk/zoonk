import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminTableRow, AdminTableRowLink } from "@/components/admin-table-row";
import { CompanyLogo } from "@/components/company-logo";
import { CopyLinkButton } from "@/components/copy-link-button";
import { AdminPagination } from "@/components/pagination";
import { RefreshWhileMaking } from "@/components/refresh-while-making";
import { StateMark } from "@/components/state-mark";
import { listCompanies } from "@/data/companies/list-companies";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { type StaffBrandPage } from "@zoonk/core/brands/pages/manage";
import { TableCell } from "@zoonk/ui/components/table";
import { CompanyMenu } from "./company-menu";

const COLUMNS: AdminTableColumn[] = [
  { label: "Website", twoLines: true },
  { label: "Page", phone: "fact", size: "wide" },
  { align: "right", label: "", size: "text" },
];

/** The furthest thing that happened to it, since each one makes the ones before old news. */
function PageState({ page, timeZone }: { page: StaffBrandPage; timeZone: string }) {
  if (page.removedAt) {
    return <StateMark state="deleted">Taken down</StateMark>;
  }

  if (page.state === "reading") {
    return <StateMark state="running">Making it</StateMark>;
  }

  if (page.state === "unreadable") {
    return <StateMark state="failed">Couldn&apos;t read it</StateMark>;
  }

  if (page.state === "refused") {
    return <StateMark state="rejected">Not allowed</StateMark>;
  }

  if (page.hasLostOwner) {
    return <StateMark state="stuck">Owner left</StateMark>;
  }

  if (page.subscribed) {
    return <StateMark state="completed">Subscribed</StateMark>;
  }

  if (page.claimedAt) {
    return <StateMark state="active">Claimed</StateMark>;
  }

  if (page.firstOpenedAt) {
    return (
      <StateMark state="read">Opened {formatDate(page.firstOpenedAt, { timeZone })}</StateMark>
    );
  }

  return page.state === "needsProof" ? (
    <StateMark state="open">Owner must ask</StateMark>
  ) : (
    <StateMark state="pending">Not opened</StateMark>
  );
}

function CompanyRow({ page, timeZone }: { page: StaffBrandPage; timeZone: string }) {
  const { link, organization, organizationId, removedAt } = page;
  const website = organization.domain ?? organization.slug;

  const identity = (
    <>
      <CompanyLogo logo={organization.logo} name={organization.name} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{website}</span>
        {organization.name !== website && (
          <span className="text-muted-foreground block truncate text-xs">{organization.name}</span>
        )}
      </span>
    </>
  );

  return (
    <AdminTableRow className="md:[&>td]:py-3! md:[&>td]:align-middle!">
      <TableCell>
        {link ? (
          <AdminTableRowLink
            className="flex min-w-0 items-center gap-3"
            href={`/companies/${organizationId}/open`}
            prefetch={false}
            target="_blank"
          >
            {identity}
          </AdminTableRowLink>
        ) : (
          <div className="flex min-w-0 items-center gap-3">{identity}</div>
        )}
      </TableCell>
      <TableCell>
        <PageState page={page} timeZone={timeZone} />
      </TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-2 max-md:justify-start md:pe-2">
          {link && <CopyLinkButton link={link} name={website} />}
          {!removedAt && (
            <CompanyMenu
              organizationId={organizationId}
              slug={organization.slug}
              website={website}
            />
          )}
        </div>
      </TableCell>
    </AdminTableRow>
  );
}

export async function CompanyList({
  searchParams,
}: {
  searchParams: PageProps<"/companies">["searchParams"];
}) {
  const [timeZone, params] = await Promise.all([getAdminTimeZone(), searchParams]);
  const { limit, page, search } = parseSearchParams(params);

  const {
    page: shownPage,
    pages,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listCompanies({ limit, offset, search }),
    page,
  });

  return (
    <>
      {pages.some((row) => row.state === "reading" && !row.removedAt) && <RefreshWhileMaking />}

      <AdminTableColumns
        columns={COLUMNS}
        emptyLabel={emptyListLabel({ noun: "company pages", search })}
        isEmpty={pages.length === 0}
      >
        {pages.map((row) => (
          <CompanyRow key={row.organizationId} page={row} timeZone={timeZone} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/companies"
        limit={limit}
        page={shownPage}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function CompanyListSkeleton() {
  return <AdminTableColumnsSkeleton columns={COLUMNS} />;
}
