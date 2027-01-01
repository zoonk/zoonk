import { CompanyRootPage } from "@/components/app/company-page";
import { TeamCards } from "@/components/people/team-cards";
import { getGroupPath } from "@/lib/lead-paths";
import { getMyPlace } from "@/lib/my-company";
import { getGroups } from "@/lib/reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/team">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The page of the team somebody leads.", message: "Team" }) };
}

/** Whoever leads one team goes right to it. */
async function Teams({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "team" });
  const groups = await getGroups(address);
  const [only, ...others] = groups;

  if (only && others.length === 0) {
    redirect({ href: getGroupPath(address, only.id), locale: await getAppLocale() });
  }

  return <TeamCards canAdd={false} company={address} isAll teams={groups} />;
}

export default async function TeamPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      title={t({ description: "The page of the team somebody leads.", message: "Team" })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Teams params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
