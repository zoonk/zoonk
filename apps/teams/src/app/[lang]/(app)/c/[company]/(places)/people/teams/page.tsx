import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { ListRowsSkeleton } from "@/components/people/list-rows-skeleton";
import { NewTeam } from "@/components/people/new-team";
import { PeopleTabs } from "@/components/people/people-tabs";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getGroups, getPeople } from "@/lib/reads";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { UsersIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted, getFormatter } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/teams">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Teams") };
}

async function Teams({ params }: Pick<Props, "params">) {
  const [t, format, { address }] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getMyPlace({ params, place: "people" }),
  ]);

  const [groups, { total }] = await Promise.all([
    getGroups(address),
    getPeople({ company: address }),
  ]);

  return (
    <PageTabsGroup>
      <PeopleTabs company={address} current="teams" people={total} teams={groups.length} />
      {groups.length === 0 ? (
        <EmptyPlace icon={UsersIcon} title={t("No teams yet")} />
      ) : (
        <ListGroup>
          {groups.map(({ id, leads, name, people }) => (
            <ListRowLink href={getCompanyPath(address, `/people/teams/${id}`)} key={id}>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                {leads.length > 0 && (
                  <ListRowDescription>
                    {format.list(leads.map((lead) => lead.name))}
                  </ListRowDescription>
                )}
              </ListRowContent>
              <ListRowTrailing>{format.number(people)}</ListRowTrailing>
            </ListRowLink>
          ))}
        </ListGroup>
      )}
    </PageTabsGroup>
  );
}

/** With the list and never before it: whichever came first would hold back the other. */
async function Add({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "people" });
  await Promise.all([getGroups(address), getPeople({ company: address })]);
  return <NewTeam company={address} />;
}

export default async function TeamsPage({ params }: Props) {
  const t = await getExtracted();
  const title = t({ id: "coworkers", message: "People" });

  return (
    <Suspense
      fallback={
        <CompanyRootPage title={title}>
          <ListRowsSkeleton />
        </CompanyRootPage>
      }
    >
      <CompanyRootPage action={<Add params={params} />} title={title}>
        <Teams params={params} />
      </CompanyRootPage>
    </Suspense>
  );
}
