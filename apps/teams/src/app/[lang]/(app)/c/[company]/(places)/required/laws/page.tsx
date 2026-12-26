import { LawList, LawListTitle } from "@/components/required/law-list";
import { getMyPlace } from "@/lib/my-company";
import { getSettings } from "@/lib/reads";
import { getRequiredPath, readPlaceParam } from "@/lib/required-paths";
import { getLawList } from "@/lib/required-reads";
import { getLawsTitle, getRequiredTitle } from "@/lib/required-words";
import { companyFactsSchema } from "@zoonk/core/teams/company/company-facts";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/laws">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getLawsTitle() };
}

/** Its title names the place, so the page waits for it whole. */
async function LawsFrame({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ address }, query, label] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    searchParams,
    getRequiredTitle(),
  ]);

  const [list, settings] = await Promise.all([
    getLawList(address, readPlaceParam(query)),
    getSettings(address),
  ]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(address), label }}
      title={<LawListTitle asksRegion={list.asksRegion} place={list.place} />}
    >
      <LawList company={address} facts={companyFactsSchema.strip().parse(settings)} list={list} />
    </PlaceChildPage>
  );
}

export default async function LawsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={await getRequiredTitle()} />}>
      <LawsFrame params={params} searchParams={searchParams} />
    </Suspense>
  );
}
