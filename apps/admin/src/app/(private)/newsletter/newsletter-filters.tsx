import { AdminToolbar } from "@/components/admin-page";
import { AdminQuerySelect } from "@/components/admin-query-select";
import { AdminSearch, AdminSearchSkeleton } from "@/components/admin-search";
import { AdminTabs } from "@/components/admin-tabs";
import { buildEnumFilterOptions } from "@/lib/enum-filter-options";
import { LANGUAGE_FILTER_OPTIONS } from "@/lib/language-filter";
import {
  NEWSLETTER_SOURCE_OPTIONS,
  buildNewsletterHref,
  parseNewsletterFilters,
} from "./_utils/newsletter-list-params";

export async function NewsletterFilters({
  searchParams,
}: Pick<PageProps<"/newsletter">, "searchParams">) {
  const filters = parseNewsletterFilters(await searchParams);

  return (
    <AdminToolbar>
      <AdminSearch placeholder="Search by email…" />

      <AdminTabs
        label="Source"
        options={buildEnumFilterOptions({
          allLabel: "All sources",
          buildHref: (source) => buildNewsletterHref("/newsletter", { ...filters, source }),
          current: filters.source,
          options: NEWSLETTER_SOURCE_OPTIONS,
        })}
      />

      <AdminQuerySelect
        allLabel="All languages"
        label="Language"
        name="language"
        options={LANGUAGE_FILTER_OPTIONS}
      />
    </AdminToolbar>
  );
}

export function NewsletterFiltersSkeleton() {
  return (
    <AdminToolbar>
      <AdminSearchSkeleton />
    </AdminToolbar>
  );
}
