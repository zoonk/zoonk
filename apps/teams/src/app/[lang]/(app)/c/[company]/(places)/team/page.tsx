import { CompanyRootPage } from "@/components/app/company-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { NewPeople } from "@/components/path/new-people";
import { MyTeam } from "@/components/results/my-team";
import { getMyTeam } from "@/lib/lead-reads";
import { getMyPlace } from "@/lib/my-company";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/team">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The page of the team somebody leads.", message: "My team" }) };
}

async function Team({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "team" });
  const seen = await getMyTeam(address);

  if (seen.status !== "ready") {
    notFound();
  }

  return (
    <FreshVisit>
      <MyTeam company={address} {...seen.data} />
    </FreshVisit>
  );
}

export default async function TeamPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      className="gap-10"
      title={t({ description: "The page of the team somebody leads.", message: "My team" })}
    >
      <Suspense fallback={null}>
        <NewPeople params={params} />
      </Suspense>
      <Suspense fallback={<RowsSkeleton lead />}>
        <Team params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
