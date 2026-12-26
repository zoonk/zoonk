import { CompanyChildPage } from "@/components/app/company-child-page";
import { LawList, LawListTitle } from "@/components/required/law-list";
import { getMyPlace } from "@/lib/my-company";
import { getSettings } from "@/lib/reads";
import { readPlaceParam } from "@/lib/required-paths";
import { getLawList } from "@/lib/required-reads";
import { getLawsTitle, getRequiredTitle } from "@/lib/required-words";
import { companyFactsSchema } from "@zoonk/core/teams/company/company-facts";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/c/[company]/required/laws">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getLawsTitle() };
}

/** One read for the title and the list: whichever came first would hold back the other. */
async function readList({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ address }, query] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    searchParams,
  ]);

  const [list, settings] = await Promise.all([
    getLawList(address, readPlaceParam(query)),
    getSettings(address),
  ]);

  return { address, facts: companyFactsSchema.strip().parse(settings), list };
}

async function Title(props: Pick<Props, "params" | "searchParams">) {
  const { list } = await readList(props);
  return <LawListTitle place={list.place} />;
}

async function Laws(props: Pick<Props, "params" | "searchParams">) {
  const { address, facts, list } = await readList(props);
  return <LawList company={address} facts={facts} list={list} />;
}

export default async function LawsPage({ params, searchParams }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      params={params}
      title={<Title params={params} searchParams={searchParams} />}
    >
      <Laws params={params} searchParams={searchParams} />
    </CompanyChildPage>
  );
}
