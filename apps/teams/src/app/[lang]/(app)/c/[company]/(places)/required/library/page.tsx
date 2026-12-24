import { LawLibrary } from "@/components/required/law-library";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getLawList } from "@/lib/required-reads";
import { getLibraryTitle, getRequiredTitle } from "@/lib/required-words";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { Suspense } from "react";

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
      shown={place === "all" ? "all" : "here"}
    />
  );
}

async function LibraryFrame({ params, searchParams }: Props) {
  const [required, title, { company }] = await Promise.all([
    getRequiredTitle(),
    getLibraryTitle(),
    params,
  ]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company), label: required }}
      className="gap-8"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Library params={params} searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function LibraryPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <LibraryFrame {...props} />
    </Suspense>
  );
}
