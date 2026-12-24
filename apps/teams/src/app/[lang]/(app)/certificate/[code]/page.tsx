import { CertificateView } from "@/components/required/certificate-view";
import { StepPage } from "@/components/steps/step-page";
import { readCertificate } from "@zoonk/core/teams/proof/read-certificate";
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
  const [t, { code }] = await Promise.all([getExtracted(), params]);
  const certificate = await readCertificate(code);

  return certificate ? (
    <CertificateView certificate={certificate} />
  ) : (
    <StepPage
      title={t({
        description: "Somebody typed the code of a certificate that doesn't exist.",
        message: "We don’t have a certificate with this code",
      })}
    >
      <p className="text-muted-foreground">
        {t({
          description: "Under a certificate's code that we don't know.",
          message: "Check the code on the paper. It’s 12 letters and numbers.",
        })}
      </p>
    </StepPage>
  );
}

export default function CertificatePage({ params }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Certificate params={params} />
    </Suspense>
  );
}
