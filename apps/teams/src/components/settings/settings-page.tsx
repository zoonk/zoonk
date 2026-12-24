import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ListRowsSkeleton } from "../people/list-rows-skeleton";

type Page = Omit<React.ComponentProps<typeof PlaceChildPage>, "back" | "children" | "measure">;

async function Loaded({
  back,
  params,
  render,
  ...page
}: Page & {
  back?: (company: MyCompany) => { href: string; label: string };
  params: Promise<{ company: string }>;
  render: (company: MyCompany) => Promise<React.ReactNode> | React.ReactNode;
}) {
  const [t, company] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "settings" }),
  ]);

  return (
    <PlaceChildPage
      back={
        back?.(company) ?? {
          href: getCompanyPath(company.address, "/settings"),
          label: t("Settings"),
        }
      }
      measure="column"
      {...page}
    >
      {await render(company)}
    </PlaceChildPage>
  );
}

/** One of the settings, whose way back is the list of them. All of them are one column wide, so its end never jumps. */
export function SettingsPage({
  pendingTitle,
  ...props
}: React.ComponentProps<typeof Loaded> & {
  /** For a title that's read too. */
  pendingTitle?: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton measure="column" title={pendingTitle ?? props.title}>
          <ListRowsSkeleton face={false} />
        </PlaceChildPageSkeleton>
      }
    >
      <Loaded {...props} />
    </Suspense>
  );
}
