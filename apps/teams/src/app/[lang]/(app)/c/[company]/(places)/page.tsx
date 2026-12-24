import { CompanyRootPage } from "@/components/app/company-page";
import { Home } from "@/components/results/home";
import { MyToday, MyTodayAfterHome } from "@/components/today/my-today";
import { getHome } from "@/lib/lead-reads";
import { getMyPlace } from "@/lib/my-company";
import { getToday } from "@/lib/my-learning";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

/** Whoever runs it sees what waits for a yes, and what was given to them after it, like everybody's. */
async function Today({ params }: Pick<Props, "params">) {
  const { address, name, role } = await getMyPlace({ params, place: "today" });
  const runs = role === "runs" || role === "owns";
  const [home, mine] = await Promise.all([runs ? getHome(address) : null, getToday(address)]);

  if (mine.status !== "ready" || (home && home.status !== "ready")) {
    notFound();
  }

  if (!home) {
    return <MyToday company={address} companyName={name} {...mine.data} />;
  }

  return (
    <>
      <Home company={address} {...home.data} />
      <MyTodayAfterHome
        company={address}
        companyName={name}
        isEmpty={home.data.decisions.length === 0 && !home.data.newPeople}
        {...mine.data}
      />
    </>
  );
}

export default async function TodayPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage className="gap-10" title={t("Today")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Today params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
