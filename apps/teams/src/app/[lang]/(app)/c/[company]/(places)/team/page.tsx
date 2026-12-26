import { CompanyRootPage } from "@/components/app/company-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { NewPeople } from "@/components/path/new-people";
import { MyTeam } from "@/components/results/my-team";
import { getMyPlace } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { getMyTeam, getWritten } from "@/lib/team-reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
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
    return missing();
  }

  const { now } = seen.data;
  const written = now && (await getWritten({ company: address, id: now.id, kind: now.kind }));

  return (
    <FreshVisit>
      <MyTeam
        company={address}
        wrote={written?.status === "ready" ? written.data : []}
        {...seen.data}
      >
        <NewPeople params={params} />
      </MyTeam>
    </FreshVisit>
  );
}

export default async function TeamPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      title={t({ description: "The page of the team somebody leads.", message: "My team" })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Team params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
