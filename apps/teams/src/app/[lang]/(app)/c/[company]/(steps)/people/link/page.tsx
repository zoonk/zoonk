import { FreshVisit } from "@/components/app/fresh-visit";
import { JoinLinks } from "@/components/people/join-links";
import { SendLink } from "@/components/people/send-link";
import { StepSkeleton } from "@/components/steps/step-page";
import { getOffer } from "@/lib/billing";
import { getMyCompany } from "@/lib/my-company";
import { getPlaces } from "@/lib/places";
import { getGroups, getJoinLinks } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/link">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Send a link") };
}

async function Link({ params }: Pick<Props, "params">) {
  const company = await getMyCompany(params);

  if (!company) {
    return missing();
  }

  const runs = getPlaces(company).includes("people");

  const [groups, links, offer] = await Promise.all([
    getGroups(company.address),
    runs ? getJoinLinks(company.address) : [],
    runs ? getOffer(params) : null,
  ]);

  return (
    <FreshVisit>
      <SendLink company={company} groups={groups} offer={offer}>
        <JoinLinks company={company.address} links={links} />
      </SendLink>
    </FreshVisit>
  );
}

export default function SendLinkPage({ params }: Props) {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <Link params={params} />
    </Suspense>
  );
}
