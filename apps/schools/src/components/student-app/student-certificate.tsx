"use client";

import { getCertificateUrl } from "@/lib/training/certificate-url";
import { type StudentCertificates } from "@zoonk/core/schools/student/get-certificates";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useCertificateDate } from "@zoonk/learn/certificates/certificate-labels";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Certificate } from "@zoonk/print/documents/certificate";
import { getPaper } from "@zoonk/print/paper";
import { PrintArea } from "@zoonk/print/print-area";
import { Button } from "@zoonk/ui/components/button";
import { getCertificateDisplayUrl } from "@zoonk/utils/certificate-links";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A student's certificate as the school prints it. Whoever checks its code sees initials instead of the name. */
export function StudentCertificate({
  certificate: { code, completedOn, language, title },
  name,
  school: { crestUrl, name: schoolName, place },
}: Pick<StudentCertificates, "name" | "school"> & {
  certificate: StudentCertificates["certificates"][number];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const date = useCertificateDate();
  const url = getCertificateUrl(code);

  return (
    <PlaceChildPage
      actions={
        <Button onClick={() => globalThis.print()} size="bar" variant="outline">
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {t({ description: "Prints this page.", message: "Print" })}
        </Button>
      }
      back={{ href: "/subjects", label: t("Subjects") }}
      title={t("Your certificate")}
    >
      <PrintArea onScreen="paper">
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
      </PrintArea>
    </PlaceChildPage>
  );
}
