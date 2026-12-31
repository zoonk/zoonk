import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { PLACE_PATHS, runsCompany } from "@/lib/places";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Page = React.ComponentProps<typeof PlaceChildPage>;

type Props = Omit<Page, "back"> & {
  /** Where it goes back to, after the company's address. */
  back: { label: string; path: string };
  params: Promise<{ company: string }>;
};

async function Opened({ back: { label, path }, params, ...page }: Props) {
  const [t, { company }, mine] = await Promise.all([getExtracted(), params, getMyCompany(params)]);

  // Settings is no page of whoever doesn't run the company, though one of its links may have brought them.
  const back =
    path.startsWith(PLACE_PATHS.settings) && mine && !runsCompany(mine)
      ? {
          href: getCompanyPath(company),
          label: t({
            description: "[app-home] The first page of a company's app.",
            message: "Home",
          }),
        }
      : { href: getCompanyPath(company, path), label };

  return <PlaceChildPage back={back} {...page} />;
}

/**
 * Everything in it waits together, its actions included: a part that came first would hold back the
 * rest, and one that came last would push it down.
 */
export function CompanyChildPage({ pending, ...page }: Props & { pending?: React.ReactNode }) {
  const { back, measure, title } = page;

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton back={back.label} measure={measure} title={title}>
          {pending}
        </PlaceChildPageSkeleton>
      }
    >
      <Opened {...page} />
    </Suspense>
  );
}
