import { CompanyChildPage } from "@/components/app/company-child-page";
import { LawList } from "@/components/required/law-list";
import { getMyPlace } from "@/lib/my-company";
import { getSettings } from "@/lib/reads";
import { readPlaceParam } from "@/lib/required-paths";
import { getLawList, getRequired } from "@/lib/required-reads";
import { getLawsTitle, getRequiredTitle } from "@/lib/required-words";
import { companyFactsSchema } from "@zoonk/core/teams/company/company-facts";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/c/[company]/required/laws">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getLawsTitle() };
}

async function Laws({ params, searchParams }: Props) {
  const [{ address }, query] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    searchParams,
  ]);

  const [list, settings, { today, trainings }] = await Promise.all([
    getLawList(address, readPlaceParam(query)),
    getSettings(address),
    getRequired(address),
  ]);

  return (
    <LawList
      company={address}
      facts={companyFactsSchema.strip().parse(settings)}
      going={trainings}
      list={list}
      today={today}
    />
  );
}

export default async function LawsPage(props: Props) {
  const [back, title] = await Promise.all([getRequiredTitle(), getLawsTitle()]);

  return (
    <CompanyChildPage back={{ label: back, path: "/required" }} params={props.params} title={title}>
      <Laws {...props} />
    </CompanyChildPage>
  );
}
