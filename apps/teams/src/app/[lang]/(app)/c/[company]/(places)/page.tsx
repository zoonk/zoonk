import { CompanyRootPage } from "@/components/app/company-page";
import { DayOne } from "@/components/company/day-one";
import { MyToday } from "@/components/today/my-today";
import { getOffer } from "@/lib/billing";
import { getMyPlace } from "@/lib/my-company";
import { getToday } from "@/lib/my-learning";
import { hasSettings } from "@/lib/places";
import { getDayOne } from "@/lib/reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

async function readDayOne(params: Props["params"]) {
  const company = await getMyPlace({ params, place: "today" });
  const day = hasSettings(company) ? await getDayOne(company.address) : null;
  return { company, day };
}

/** A company's first day says it's open. From the first thing it gives on, this is Today. */
async function Title({ params }: Pick<Props, "params">) {
  const [t, { company, day }] = await Promise.all([getExtracted(), readDayOne(params)]);

  return day
    ? t({
        description: "Title of a new company's page, on its first day.",
        message: "{company} is open",
        values: { company: company.name },
      })
    : t("Today");
}

async function Today({ params }: Pick<Props, "params">) {
  const { company, day } = await readDayOne(params);

  if (day) {
    return <DayOne company={company} day={day} offer={await getOffer(params)} />;
  }

  const { address, name } = company;
  const seen = await getToday(address);

  if (seen.status !== "ready") {
    notFound();
  }

  return <MyToday company={address} companyName={name} {...seen.data} />;
}

export default function TodayPage({ params }: Props) {
  return (
    <CompanyRootPage
      className="gap-10"
      title={
        <Suspense fallback={<Skeleton className="h-10 w-40" />}>
          <Title params={params} />
        </Suspense>
      }
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Today params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
