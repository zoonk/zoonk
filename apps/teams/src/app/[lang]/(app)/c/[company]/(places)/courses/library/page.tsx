import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { LibrarySearch } from "@/components/library/library-search";
import { WhoRow } from "@/components/library/who-row";
import { LANGUAGE_PARAM } from "@/lib/library-paths";
import { getMyPlace } from "@/lib/my-company";
import { getWhoLearnsAlone } from "@/lib/my-library";
import { getWritingCost } from "@/lib/my-trainings";
import { leadsPeople, runsCompany } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { isValidLocale } from "@zoonk/utils/locale";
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
  const [{ address, leads, role }, asked] = await Promise.all([
    getMyPlace({ params, place: "courses" }),
    searchParams,
  ]);

  const language = asked[LANGUAGE_PARAM];

  const [{ today }, cost] = await Promise.all([
    getWhoLearnsAlone(address).then(readyOrMissing),
    getWritingCost(address).then(readyOrMissing),
  ]);

  const runs = runsCompany({ role });

  return (
    <>
      <FreshVisit>
        <LibrarySearch
          company={address}
          cost={cost}
          mayGive={leadsPeople({ leads, role })}
          opensOn={typeof language === "string" && isValidLocale(language) ? language : null}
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
