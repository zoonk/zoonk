import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { LibrarySearch } from "@/components/library/library-search";
import { WhoRow } from "@/components/library/who-row";
import { getMyPlace } from "@/lib/my-company";
import { getWhoLearnsAlone } from "@/lib/my-library";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/courses/library">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page of the courses zoonk.com has, for a company to give.",
    message: "Zoonk’s courses",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Library({ params, searchParams }: Props) {
  const [{ address, leads, role }, { subject }] = await Promise.all([
    getMyPlace({ params, place: "courses" }),
    searchParams,
  ]);

  const { today } = readyOrMissing(await getWhoLearnsAlone(address));
  const runs = role === "runs" || role === "owns";

  return (
    <>
      <FreshVisit>
        <LibrarySearch
          company={address}
          mayGive={leadsPeople({ leads, role })}
          subject={typeof subject === "string" ? subject : undefined}
          today={today}
        />
      </FreshVisit>
      <WhoRow company={address} mayChange={runs} />
    </>
  );
}

export default async function LibraryPage({ params, searchParams }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Courses"), path: "/courses" }}
      params={params}
      title={await getTitle()}
    >
      <Library params={params} searchParams={searchParams} />
    </CompanyChildPage>
  );
}
