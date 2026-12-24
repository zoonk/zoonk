import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { PastFound } from "@/components/required/past-found";
import { getMyPlace } from "@/lib/my-company";
import { getPastList } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/required/past/[list]">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();
  return t("We read your list");
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Found({ params }: Pick<Props, "params">) {
  const [{ address }, { list }] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    params,
  ]);

  return (
    <FreshVisit>
      <PastFound company={address} list={await getPastList(address, list)} />
    </FreshVisit>
  );
}

export default async function PastListPage({ params }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      params={params}
      title={await getTitle()}
    >
      <Found params={params} />
    </CompanyChildPage>
  );
}
