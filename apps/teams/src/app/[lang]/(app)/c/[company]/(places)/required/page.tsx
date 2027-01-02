import { CompanyRootPage } from "@/components/app/company-page";
import { RequiredBar } from "@/components/required/required-bar";
import {
  RequiredCovers,
  RequiredSkeleton,
  RequiredStart,
} from "@/components/required/required-covers";
import { getMyPlace } from "@/lib/my-company";
import { getSettings } from "@/lib/reads";
import { getRequired, getSentCertificates } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getRequiredTitle() };
}

async function readRequired({ params }: Pick<Props, "params">) {
  const { address, color } = await getMyPlace({ params, place: "required" });

  const [required, sent, { country, region }] = await Promise.all([
    getRequired(address),
    getSentCertificates(address),
    getSettings(address),
  ]);

  return { address, color, place: { country, region }, required, sent };
}

async function Required({ params }: Pick<Props, "params">) {
  const { address, color, place, required } = await readRequired({ params });

  return required.trainings.length > 0 ? (
    <RequiredCovers color={color} company={address} {...required} />
  ) : (
    <RequiredStart company={address} place={place} />
  );
}

/** With the covers and never before them: whichever came first would hold back the other. */
async function Bar({ params }: Pick<Props, "params">) {
  const { address, required, sent } = await readRequired({ params });

  return (
    <RequiredBar
      company={address}
      hasTrainings={required.trainings.length > 0}
      sent={sent.length}
    />
  );
}

export default async function RequiredPage({ params }: Props) {
  const title = await getRequiredTitle();

  return (
    <Suspense
      fallback={
        <CompanyRootPage title={title}>
          <RequiredSkeleton />
        </CompanyRootPage>
      }
    >
      <CompanyRootPage action={<Bar params={params} />} title={title}>
        <Required params={params} />
      </CompanyRootPage>
    </Suspense>
  );
}
