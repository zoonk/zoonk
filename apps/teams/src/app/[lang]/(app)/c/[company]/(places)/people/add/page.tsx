import { FreshVisit } from "@/components/app/fresh-visit";
import { getPeopleBack } from "@/components/app/people-back";
import { BringPeople } from "@/components/people/bring-people";
import { JoinLinks } from "@/components/people/join-links";
import { getOffer } from "@/lib/billing";
import { getMyPlace } from "@/lib/my-company";
import { getJoinLinks } from "@/lib/reads";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/add">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title of the page where a company brings its people in, by name and email.",
    message: "Who’s on your team?",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Bring({ params }: Pick<Props, "params">) {
  const [company, offer, title] = await Promise.all([
    getMyPlace({ params, place: "people" }),
    getOffer(params),
    getTitle(),
  ]);

  const links = await getJoinLinks(company.address);

  return (
    <PlaceChildPage back={await getPeopleBack(company)} title={title}>
      <FreshVisit>
        <BringPeople company={company.address} offer={offer} />
      </FreshVisit>
      <div className="max-w-200">
        <JoinLinks company={company.address} links={links} />
      </div>
    </PlaceChildPage>
  );
}

export default function BringPeoplePage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Bring params={params} />
    </Suspense>
  );
}
