import { WaitingPeople } from "@/components/people/waiting-people";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getPlaces } from "@/lib/places";
import { getWaitingPeople } from "@/lib/reads";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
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

/** For whoever runs it, and for whoever leads the team they'd be in. */
async function Waiting({ params }: Pick<Props, "params">) {
  const [t, company] = await Promise.all([getExtracted(), getMyCompany(params)]);

  if (!company) {
    notFound();
  }

  const { address } = company;
  const people = await getWaitingPeople(address);
  const isRunning = getPlaces(company).includes("people");

  return (
    <PlaceChildPage
      back={
        isRunning
          ? {
              href: getCompanyPath(address, "/people"),
              label: t({ id: "coworkers", message: "People" }),
            }
          : { href: getCompanyPath(address), label: t("Today") }
      }
      title={t({
        description: "Title over the people who asked to join a company.",
        message: "Want to join",
      })}
    >
      <WaitingPeople company={address} people={people} />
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
