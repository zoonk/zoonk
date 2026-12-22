import { type AdminQueryParams, buildAdminHref } from "@/lib/admin-href";
import { PagePagination } from "@zoonk/ui/components/pagination";
import Link from "next/link";

const WORDS = {
  label: "pagination",
  more: "More pages",
  next: "Next",
  nextPage: "Go to next page",
  previous: "Previous",
  previousPage: "Go to previous page",
};

export function AdminPagination({
  basePath,
  limit,
  page,
  queryParams,
  search,
  totalPages,
}: {
  basePath: string;
  limit: number;
  page: number;
  queryParams?: AdminQueryParams;
  search?: string;
  totalPages: number;
}) {
  return (
    <PagePagination
      page={page}
      pages={totalPages}
      renderLink={(pageNumber) => (
        <Link
          href={buildAdminHref({
            params: {
              ...queryParams,
              limit: limit.toString(),
              page: pageNumber.toString(),
              search,
            },
            path: basePath,
          })}
          prefetch
        />
      )}
      words={WORDS}
    />
  );
}
