import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany, getMyPlace } from "@/lib/my-company";
import { runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ListRowsSkeleton } from "../people/list-rows-skeleton";
import { DetailShown } from "./detail-shown";

type Params = Promise<{ company: string }>;

type Props = Pick<React.ComponentProps<typeof PlaceChildPage>, "actions" | "title"> & {
  /** For a page opened from another one's pane, and not from the list. */
  inside?: { label: string; path: string };
  /** Whoever doesn't run the company has no list, and one of its links may have brought them here. */
  isForAnybody?: boolean;
  params: Params;
  render: (company: MyCompany) => Promise<React.ReactNode> | React.ReactNode;
};

async function getReader({ isForAnybody, params }: Pick<Props, "isForAnybody" | "params">) {
  return isForAnybody
    ? ((await getMyCompany(params)) ?? (await missing()))
    : getMyPlace({ params, place: "settings" });
}

async function Loaded({ inside, isForAnybody, params, render, ...page }: Props) {
  const [t, company] = await Promise.all([getExtracted(), getReader({ isForAnybody, params })]);
  const content = await render(company);
  const { address } = company;

  if (!runsCompany(company)) {
    return (
      <PlaceChildPage
        back={{
          href: getCompanyPath(address),
          label: t({
            description: "[app-home] The first page of a company's app.",
            message: "Home",
          }),
        }}
        measure="column"
        {...page}
      >
        <span data-no-list hidden />
        {content}
      </PlaceChildPage>
    );
  }

  return (
    <PlaceChildPage
      back={
        inside
          ? { href: getCompanyPath(address, inside.path), label: inside.label }
          : { href: getCompanyPath(address, "/settings"), label: t("Settings") }
      }
      measure="column"
      pane={inside ? "inner" : "first"}
      {...page}
    >
      <DetailShown />
      {content}
    </PlaceChildPage>
  );
}

/** One of Settings' pages: beside the list where there's room for both, else in its place. */
export async function SettingsPage({
  pending,
  pendingTitle,
  ...page
}: Props & { pending?: React.ReactNode; pendingTitle?: React.ReactNode }) {
  const t = await getExtracted();
  const { inside, title } = page;

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton
          back={inside?.label ?? t("Settings")}
          measure="column"
          pane={inside ? "inner" : "first"}
          title={pendingTitle ?? title}
        >
          {pending ?? <ListRowsSkeleton face={false} />}
        </PlaceChildPageSkeleton>
      }
    >
      <Loaded {...page} />
    </Suspense>
  );
}
