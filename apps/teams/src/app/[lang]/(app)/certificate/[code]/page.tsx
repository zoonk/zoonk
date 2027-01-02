import { CertificateView } from "@/components/required/certificate-view";
import { FindCertificate } from "@/components/required/find-certificate";
import { StepPage } from "@/components/steps/step-page";
import { decodeRouteParam } from "@zoonk/core/navigation/decode-route-param";
import { readCertificate } from "@zoonk/core/teams/proof/read-certificate";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/certificate/[code]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "Title of a certificate's page.", message: "Certificate" }) };
}

/** What a printed code opens for anybody who types it. */
async function Certificate({ params }: Pick<Props, "params">) {
  const [{ code }, locale] = await Promise.all([params, getAppLocale()]);
  const certificate = await readCertificate(code, locale);

  return certificate ? (
    <CertificateView certificate={certificate} />
  ) : (
    <FindCertificate key={code} typed={decodeRouteParam(code)} />
  );
}

export default function CertificatePage({ params }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Certificate params={params} />
    </Suspense>
  );
}
