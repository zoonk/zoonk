import { WhatTheySee } from "@/components/settings/what-they-see";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getOwnNotice } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/what-they-see">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who sees what") };
}

async function Sees({ params }: Pick<Props, "params">) {
  const [t, company] = await Promise.all([getExtracted(), getMyCompany(params)]);

  if (!company) {
    return missing();
  }

  const { askedByLaw, line } = await getOwnNotice(company.address);

  return (
    <PlaceChildPage
      back={{
        href: getCompanyPath(company.address),
        label: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
      }}
      title={t("Who sees what")}
    >
      <WhatTheySee askedByLaw={askedByLaw} companyName={company.name} line={line} />
    </PlaceChildPage>
  );
}

export default async function WhatTheySeePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton
          back={t({
            description: "[app-home] The first page of a company's app.",
            message: "Home",
          })}
          title={t("Who sees what")}
        />
      }
    >
      <Sees params={params} />
    </Suspense>
  );
}
