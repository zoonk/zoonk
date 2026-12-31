import { WaitingPeople } from "@/components/people/waiting-people";
import { getOffer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getPlaces } from "@/lib/places";
import { getWaitingPeople } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/waiting">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Title over the people who asked to join a company.",
      message: "Want to join",
    }),
  };
}

// copied-on-purpose: Next reads a page's title and first look from its own file.
async function Waiting({ params }: Pick<Props, "params">) {
  const [t, company] = await Promise.all([getExtracted(), getMyCompany(params)]);

  if (!company) {
    return missing();
  }

  const { address } = company;
  const isRunning = getPlaces(company).includes("people");

  const [people, offer] = await Promise.all([
    getWaitingPeople(address),
    isRunning ? getOffer(params) : null,
  ]);

  return (
    <PlaceChildPage
      back={
        isRunning
          ? {
              href: getCompanyPath(address, "/people"),
              label: t({ id: "coworkers", message: "People" }),
            }
          : {
              href: getCompanyPath(address),
              label: t({
                description: "[app-home] The first page of a company's app.",
                message: "Home",
              }),
            }
      }
      title={t({
        description: "Title over the people who asked to join a company.",
        message: "Want to join",
      })}
    >
      <WaitingPeople company={address} offer={offer} people={people} />
    </PlaceChildPage>
  );
}

export default function WaitingPeoplePage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Waiting params={params} />
    </Suspense>
  );
}
