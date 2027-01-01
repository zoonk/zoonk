import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { BringPast } from "@/components/required/bring-past";
import { PastShelf, WaitingList } from "@/components/required/past-lists";
import { getMyPlace } from "@/lib/my-company";
import { getPastLists } from "@/lib/required-reads";
import { getPastTitle, getRequiredTitle } from "@/lib/required-words";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/c/[company]/required/past">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getPastTitle() };
}

async function Past({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "required" });
  const lists = await getPastLists(address);

  return (
    <>
      <WaitingList company={address} lists={lists} />
      <FreshVisit>
        <BringPast company={address} />
      </FreshVisit>
      <PastShelf company={address} lists={lists} />
    </>
  );
}

export default async function PastPage({ params }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      params={params}
      title={await getPastTitle()}
    >
      <Past params={params} />
    </CompanyChildPage>
  );
}
