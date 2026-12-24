import { Hours } from "@/components/hours/hours";
import { PayrollFiles } from "@/components/hours/payroll-files";
import { getCompanyPath } from "@/lib/company-paths";
import { getWorkingHours } from "@/lib/lead-reads";
import { getMyPlace } from "@/lib/my-company";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/settings/hours">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page of the hours a company's messages may arrive in.",
    message: "When we write to people",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function HoursOfCompany({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "settings" });
  const seen = await getWorkingHours(address);

  if (seen.status !== "ready") {
    notFound();
  }

  const { company: hours, groups, today } = seen.data;

  return (
    <>
      <Hours company={address} groups={groups} hours={hours} />
      <PayrollFiles company={address} today={today} />
    </>
  );
}

async function HoursFrame({ params }: Pick<Props, "params">) {
  const [t, title, { company }] = await Promise.all([getExtracted(), getTitle(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/settings"), label: t("Settings") }}
      className="gap-10"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <HoursOfCompany params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function HoursPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <HoursFrame params={params} />
    </Suspense>
  );
}
