import { CompanyChildPage } from "@/components/app/company-child-page";
import { LawLibrary } from "@/components/required/law-library";
import { getMyPlace } from "@/lib/my-company";
import { getLawList } from "@/lib/required-reads";
import { getLibraryTitle, getRequiredTitle } from "@/lib/required-words";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/c/[company]/required/library">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getLibraryTitle() };
}

async function Library({ params, searchParams }: Props) {
  const [{ address }, { place }] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    searchParams,
  ]);

  const list = await getLawList(address);

  return (
    <LawLibrary
      company={address}
      laws={list.laws}
      place={list.place}
      question={list.question}
      shown={place === "all" ? "all" : "here"}
    />
  );
}

export default async function LibraryPage({ params, searchParams }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      params={params}
      title={await getLibraryTitle()}
    >
      <Library params={params} searchParams={searchParams} />
    </CompanyChildPage>
  );
}
