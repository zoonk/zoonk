import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { listSources } from "@/data/sources/list-sources";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { parseSourceListFilters } from "./_utils/source-list-params";
import { SourceRow } from "./source-row";

const SOURCE_COLUMNS: AdminTableColumn[] = [
  { label: "Source", twoLines: true },
  { label: "Kind", phone: "hide" },
  { align: "right", label: "Last checked", phone: "hide" },
  { align: "right", label: "Good until", phone: "fact", size: "text" },
  { align: "right", label: "Used by", phone: "hide", size: "wide" },
];

export async function SourceList({ searchParams }: Pick<PageProps<"/sources">, "searchParams">) {
  const params = await searchParams;
  const { limit, page } = parseSearchParams(params);
  const { kind, search, visibility } = parseSourceListFilters(params);

  const {
    sources,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listSources({ kind, limit, offset, search, visibility }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={SOURCE_COLUMNS}
        emptyLabel={emptyListLabel({ noun: "sources", search })}
        isEmpty={sources.length === 0}
      >
        {sources.map((source) => (
          <SourceRow key={source.id} source={source} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/sources"
        limit={limit}
        page={shownPage}
        queryParams={{ kind, visibility }}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function SourceListSkeleton() {
  return <AdminTableColumnsSkeleton columns={SOURCE_COLUMNS} />;
}
