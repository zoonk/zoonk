import {
  type AdminTableColumn,
  AdminTableColumns,
  AdminTableColumnsSkeleton,
  emptyListLabel,
} from "@/components/admin-table-columns";
import { AdminPagination } from "@/components/pagination";
import { listNewsletterSubscribers } from "@/data/newsletter/list-newsletter-subscribers";
import { loadAdminPage } from "@/lib/load-admin-page";
import { parseSearchParams } from "@/lib/parse-search-params";
import { type NewsletterSource } from "@zoonk/db/enums";
import { getNewsletterQueryParams, parseNewsletterFilters } from "./_utils/newsletter-list-params";
import { NewsletterRow } from "./newsletter-row";

const columns: AdminTableColumn[] = [
  { label: "Email" },
  { label: "Language" },
  { label: "Source", size: "narrow" },
  { align: "right", label: "Signed up" },
  { align: "right", label: "", size: "text" },
];

/** Resolves the URL into primitive filters so each list state is its own cache entry. */
export async function NewsletterList({
  searchParams,
}: Pick<PageProps<"/newsletter">, "searchParams">) {
  const params = await searchParams;
  const { limit, page } = parseSearchParams(params);
  const { language, search, source } = parseNewsletterFilters(params);

  return (
    <CachedNewsletterList
      language={language}
      limit={limit}
      page={page}
      search={search}
      source={source}
    />
  );
}

async function CachedNewsletterList({
  language,
  limit,
  page,
  search,
  source,
}: {
  language?: string;
  limit: number;
  page: number;
  search?: string;
  source?: NewsletterSource;
}) {
  "use cache: private";

  const {
    subscribers,
    page: shownPage,
    totalPages,
  } = await loadAdminPage({
    limit,
    load: ({ offset }) =>
      listNewsletterSubscribers({ filters: { language, search, source }, limit, offset }),
    page,
  });

  return (
    <>
      <AdminTableColumns
        columns={columns}
        emptyLabel={emptyListLabel({ noun: "subscribers", search })}
        isEmpty={subscribers.length === 0}
      >
        {subscribers.map((subscriber) => (
          <NewsletterRow key={subscriber.id} subscriber={subscriber} />
        ))}
      </AdminTableColumns>

      <AdminPagination
        basePath="/newsletter"
        limit={limit}
        page={shownPage}
        queryParams={getNewsletterQueryParams({ language, source })}
        search={search}
        totalPages={totalPages}
      />
    </>
  );
}

export function NewsletterListSkeleton() {
  return <AdminTableColumnsSkeleton columns={columns} />;
}
