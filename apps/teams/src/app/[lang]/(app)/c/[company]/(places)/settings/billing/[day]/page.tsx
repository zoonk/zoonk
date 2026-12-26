import { CompanyChildPage } from "@/components/app/company-child-page";
import { PeopleBill } from "@/components/billing/people-bill";
import { WhoSeesBills } from "@/components/billing/who-sees-bills";
import { ListRowsSkeleton } from "@/components/people/list-rows-skeleton";
import { getPeopleBill } from "@/lib/billing";
import { getMyCompany } from "@/lib/my-company";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/billing/[day]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ id: "coworkers", message: "People" }) };
}

async function Bill({ params }: Pick<Props, "params">) {
  const mine = await getMyCompany(params);

  return mine && mine.role !== "owns" ? (
    <WhoSeesBills company={mine} />
  ) : (
    <PeopleBill bill={await getPeopleBill(params)} />
  );
}

export default async function PeopleBillPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Plan and bills"), path: "/settings/billing" }}
      measure="column"
      params={params}
      pending={<ListRowsSkeleton />}
      title={t({ id: "coworkers", message: "People" })}
    >
      <Bill params={params} />
    </CompanyChildPage>
  );
}
