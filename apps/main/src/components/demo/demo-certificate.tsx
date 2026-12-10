"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { DrawnCertificate } from "@zoonk/learn/certificates/certificate-drawing";
import { CertificateCovered } from "@zoonk/learn/certificates/certificate-meaning";
import { CertificateIntro } from "@zoonk/learn/certificates/certificate-page";

/** A certificate's page as anyone with its link sees it: who earned what, the sheet, what it covers. */
export function DemoCertificatePage({ facts }: { facts: CertificateFacts }) {
  return (
    <div className="flex flex-col pb-8">
      <CertificateIntro facts={facts} />
      <div className="mt-6" data-still-detail>
        <DrawnCertificate className="rounded-xl" facts={facts} />
      </div>
      <CertificateCovered facts={facts} />
    </div>
  );
}
