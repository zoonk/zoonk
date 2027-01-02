import { BillFiles } from "@/components/billing/bill-files";
import { BillDays, OneBill } from "@/components/billing/one-bill";
import { WhoSeesBills } from "@/components/billing/who-sees-bills";
import { SettingsPage } from "@/components/settings/settings-page";
import { BILLING_PATH } from "@/components/settings/settings-places";
import { getBill, getBillPages, getPeopleBill } from "@/lib/billing";
import { getMyCompany } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { PendingTitle } from "@zoonk/learn/shell/place-page";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/settings/billing/[day]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Plan and bills") };
}

async function readMonth(params: Props["params"]) {
  const [{ day }, { bills, month }] = await Promise.all([params, getBill(params)]);

  return (
    [month, ...bills].find((one) => one && toIsoDay(one.firstDay) === day) ?? (await missing())
  );
}

async function isOwner(params: Props["params"]): Promise<boolean> {
  return (await getMyCompany(params))?.role === "owns";
}

async function Title({ params }: Pick<Props, "params">) {
  if (await isOwner(params)) {
    return <BillDays month={await readMonth(params)} />;
  }

  const t = await getExtracted();
  return t("Plan and bills");
}

/** Only Stripe has a bill's own page, so it comes after what we know. */
async function Files({ params }: Pick<Props, "params">) {
  if (!(await isOwner(params))) {
    return null;
  }

  const [{ company }, month] = await Promise.all([params, readMonth(params)]);
  const pages = (await getBillPages(company)).get(month.id) ?? [];
  return <BillFiles month={month} pages={pages} />;
}

export default async function BillPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      actions={
        <Suspense fallback={null}>
          <Files params={params} />
        </Suspense>
      }
      inside={{ label: t("Plan and bills"), path: BILLING_PATH }}
      isForAnybody
      params={params}
      pendingTitle={<PendingTitle />}
      render={async (company) => {
        if (company.role !== "owns") {
          return <WhoSeesBills company={company} />;
        }

        const month = await readMonth(params);
        const people = month.personCents === null ? null : await getPeopleBill(params);
        return <OneBill month={month} people={people} />;
      }}
      title={<Title params={params} />}
    />
  );
}
