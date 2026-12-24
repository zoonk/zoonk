import { getCompanyPath } from "@/lib/company-paths";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { Suspense } from "react";

type Page = React.ComponentProps<typeof PlaceChildPage>;

type Props = Omit<Page, "back"> & {
  /** Where it goes back to, after the company's address. */
  back: { label: string; path: string };
  params: Promise<{ company: string }>;
};

async function Opened({ back: { label, path }, params, ...page }: Props) {
  const { company } = await params;
  return <PlaceChildPage back={{ href: getCompanyPath(company, path), label }} {...page} />;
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
