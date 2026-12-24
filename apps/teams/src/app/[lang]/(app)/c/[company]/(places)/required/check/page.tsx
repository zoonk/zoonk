import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { LawCheck } from "@/components/required/law-check";
import { getMyPlace } from "@/lib/my-company";
import { getSettings } from "@/lib/reads";
import { getLawList, getRequired } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/required/check">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title over the trainings laws ask of the company whose page this is.",
    message: "What the law asks of you",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Check({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "required" });

  const [list, settings, { trainings }] = await Promise.all([
    getLawList(address),
    getSettings(address),
    getRequired(address),
  ]);

  const reaching = new Set(list.laws.map(({ cardId }) => cardId));

  return (
    <FreshVisit>
      <LawCheck
        company={address}
        list={list}
        settings={settings}
        unasked={trainings.filter(({ cardId }) => cardId && !reaching.has(cardId))}
      />
    </FreshVisit>
  );
}

export default async function LawCheckPage({ params }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      params={params}
      title={await getTitle()}
    >
      <Check params={params} />
    </CompanyChildPage>
  );
}
