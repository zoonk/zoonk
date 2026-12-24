import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ListRowsSkeleton } from "../people/list-rows-skeleton";

type Page = Omit<React.ComponentProps<typeof PlaceChildPage>, "back" | "children">;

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
      {...page}
    >
      {await render(company)}
    </PlaceChildPage>
  );
}

/** One of the settings, whose way back is the list of them. */
export function SettingsPage(props: React.ComponentProps<typeof Loaded>) {
  const { measure, title } = props;

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "", label: "" }} measure={measure} title={title}>
          <ListRowsSkeleton face={false} />
        </PlaceChildPage>
      }
    >
      <Loaded {...props} />
    </Suspense>
  );
}
