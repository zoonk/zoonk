import { SignInGate } from "@/components/app/sign-in-gate";
import { DoorSkeleton } from "@/components/join/door-page";
import { Leaving } from "@/components/leaving/leaving";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { seeLeft } from "@zoonk/core/teams/leaving/see-left";
import { readCertificate } from "@zoonk/core/teams/proof/read-certificate";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/left/[company]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("What’s yours") };
}

/** Outside the company's own pages, since nothing else of it opens for whoever left. */
async function Left({ params }: Pick<Props, "params">) {
  const [{ company: address }, mine, locale] = await Promise.all([
    params,
    getMyCompanies(),
    getAppLocale(),
  ]);

  if (!mine) {
    return <SignInGate />;
  }

  if (mine.companies.some((company) => company.address === address)) {
    return redirect({ href: getCompanyPath(address), locale });
  }

  const left = await seeLeft(address);

  if (!left) {
    notFound();
  }

  const certificates = await Promise.all(left.codes.map((code) => readCertificate(code)));

  return (
    <Leaving
      email={mine.account.email}
      certificates={certificates.filter((certificate) => certificate !== null)}
      company={left.company}
      day={null}
      hasPasskey={left.hasPasskey}
    />
  );
}

export default function LeftPage({ params }: Props) {
  return (
    <Suspense fallback={<DoorSkeleton />}>
      <Left params={params} />
    </Suspense>
  );
}
