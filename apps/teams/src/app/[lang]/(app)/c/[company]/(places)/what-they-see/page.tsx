import { WhatTheySee } from "@/components/settings/what-they-see";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getOwnNotice } from "@/lib/reads";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/what-they-see">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("What they see") };
}

async function Sees({ params }: Pick<Props, "params">) {
  const [t, company] = await Promise.all([getExtracted(), getMyCompany(params)]);

  if (!company) {
    notFound();
  }

  const { line } = await getOwnNotice(company.address);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company.address), label: t("Today") }}
      title={t("What {company} sees", { company: company.name })}
    >
      <WhatTheySee line={line} />
    </PlaceChildPage>
  );
}

export default function WhatTheySeePage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPage back={{ href: "", label: "" }} title={<PendingTitle />} />}>
      <Sees params={params} />
    </Suspense>
  );
}
