import { LearnLink } from "@zoonk/learn/learn-link";
import { PagePagination } from "@zoonk/ui/components/pagination";
import { getExtracted } from "next-intl/server";

/** A long list's pages, in the address, so a page can be shared and gone back to. */
export async function ListPages({
  label,
  page,
  pages,
  toHref,
}: {
  label: string;
  page: number;
  pages: number;
  toHref: (page: number) => string;
}) {
  const t = await getExtracted();

  return (
    <PagePagination
      page={page}
      pages={pages}
      renderLink={(number) => <LearnLink href={toHref(number)} />}
      words={{
        label,
        more: t("More pages"),
        next: t({
          description: "[navigation-action] Goes to a list's next page.",
          message: "Next",
        }),
        nextPage: t("Next page"),
        previous: t({ description: "Goes to a list's previous page.", message: "Previous" }),
        previousPage: t("Previous page"),
      }}
    />
  );
}
