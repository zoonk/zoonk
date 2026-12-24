import { FreshVisit } from "@/components/app/fresh-visit";
import { SendLink } from "@/components/people/send-link";
import { StepPage } from "@/components/steps/step-page";
import { getOffer } from "@/lib/billing";
import { getMyCompany } from "@/lib/my-company";
import { getPlaces } from "@/lib/places";
import { getGroups } from "@/lib/reads";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/link">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Send a link") };
}

/** For whoever runs it, and for whoever leads a team, who brings people into that team. */
async function Link({ params }: Pick<Props, "params">) {
  const company = await getMyCompany(params);

  if (!company) {
    notFound();
  }

  const [groups, offer] = await Promise.all([
    getGroups(company.address),
    getPlaces(company).includes("people") ? getOffer(params) : null,
  ]);

  return (
    <FreshVisit>
      <SendLink company={company} groups={groups} offer={offer} />
    </FreshVisit>
  );
}

export default function SendLinkPage({ params }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Link params={params} />
    </Suspense>
  );
}
