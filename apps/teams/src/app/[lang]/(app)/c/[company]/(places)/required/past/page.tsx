import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { BringPast } from "@/components/required/bring-past";
import { PastLists } from "@/components/required/past-lists";
import { getMyPlace } from "@/lib/my-company";
import { getPastLists } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/required/past">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Row that brings in what people were taught before the company used Zoonk.",
    message: "Training from before Zoonk",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Past({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "required" });

  return (
    <>
      <FreshVisit>
        <BringPast company={address} />
      </FreshVisit>
      <PastLists company={address} lists={await getPastLists(address)} />
    </>
  );
}

export default async function PastPage({ params }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      measure="column"
      params={params}
      title={await getTitle()}
    >
      <Past params={params} />
    </CompanyChildPage>
  );
}
