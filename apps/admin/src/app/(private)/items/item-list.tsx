import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { getItemAnswerStats, readItemAnswerStats } from "@/data/items/get-item-answer-stats";
import { listItems } from "@/data/items/list-items";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { type ItemFormat } from "@zoonk/db";
import { parseItemListFilters } from "./_utils/item-list-params";
import { ItemRow } from "./item-row";

const columns: AdminTableColumn[] = [
  { label: "Question", twoLines: true },
  { label: "Skill", phone: "hide", size: "long" },
  { label: "Format", phone: "hide", size: "wide" },
  { align: "right", label: "Answers", phone: "fact" },
  { align: "right", label: "Right", phone: "hide" },
];

/** Resolves the URL into primitive filters so each list state is its own cache entry. */
export async function ItemList({ searchParams }: Pick<PageProps<"/items">, "searchParams">) {
  const params = await searchParams;
  const { limit, page } = parseSearchParams(params);
  const filters = parseItemListFilters(params);

  return (
    <CachedItemList
      format={filters.format}
      language={filters.language}
      limit={limit}
      page={page}
      search={filters.search}
    />
  );
}

async function CachedItemList({
  format,
  language,
  limit,
  page,
  search,
}: {
  format?: ItemFormat;
  language?: string;
  limit: number;
  page: number;
  search?: string;
}) {
  "use cache: private";

  const {
    items,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) => listItems({ format, language, limit, offset, search }),
    page,
  });

  const itemIds = items.map((item) => item.id);

  const answerStats = await getItemAnswerStats(itemIds);

  return (
    <>
      <AdminTableColumns
        columns={columns}
        emptyLabel={emptyListLabel({ noun: "practice questions", search })}
        isEmpty={items.length === 0}
      >
        {items.map((item) => (
          <ItemRow
            answerStats={readItemAnswerStats(answerStats, item.id)}
            item={item}
            key={item.id}
          />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/items"
        limit={limit}
        page={shownPage}
        queryParams={{ format, language }}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function ItemListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
