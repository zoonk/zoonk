"use client";

import { PaperPage } from "@/components/app/paper-page";
import { type StudentCertificates } from "@zoonk/core/schools/student/get-certificates";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useCertificateDate } from "@zoonk/learn/certificates/certificate-labels";
import { Certificate } from "@zoonk/print/documents/certificate";
import { getCertificateDisplayUrl } from "@zoonk/utils/certificate-links";
import { getPaper } from "@zoonk/utils/paper-size";
import { useExtracted } from "next-intl";

/** A student's certificate as the school prints it. Whoever checks its code sees initials instead of the name. */
export function StudentCertificate({
  certificate: { code, completedOn, language, title },
  name,
  school: { crestUrl, name: schoolName, place },
  url,
}: Pick<StudentCertificates, "name" | "school"> & {
  certificate: StudentCertificates["certificates"][number];
  url: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const date = useCertificateDate();

  return (
    <PaperPage
      back={{ href: "/subjects", label: t("Subjects") }}
      print={t({ description: "Prints this page.", message: "Print" })}
      title={t("Your certificate")}
    >
      <Certificate
        check={{
          label: t({
            description:
              "Above a certificate's link and QR code, which open the page that proves it's real.",
            message: "Verify this certificate",
          }),
          shown: getCertificateDisplayUrl(url),
          url,
        }}
        course={{ language, title }}
        day={date.long(completedOn)}
        id={code}
        lang={locale}
        paper={getPaper(place)}
        school={{ crest: crestUrl ?? undefined, name: schoolName }}
        student={name}
        title={t({
          description: "The kind of document, above the learner's name on a certificate.",
          message: "Certificate of completion",
        })}
      />
    </PaperPage>
  );
}
