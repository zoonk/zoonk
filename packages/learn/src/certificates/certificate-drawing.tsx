"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  useCertificateDate,
  useCertificateName,
  useCertificateSentence,
} from "./certificate-labels";
import "./certificate-drawing.css";

/** For where the certificate's picture can't be shown (no subscription) or can't be read (a small stage). */
export function DrawnCertificate({
  className,
  facts,
}: {
  className?: string;
  facts: Pick<
    CertificateFacts,
    | "audience"
    | "completedOn"
    | "courseLevel"
    | "kind"
    | "level"
    | "recipientName"
    | "targetLanguage"
    | "title"
  >;
}) {
  // Its own namespace, so a public page can draw it with only these words.
  const t = useExtracted("certificateDrawing");
  const certificateName = useCertificateName();
  const sentence = useCertificateSentence();
  const date = useCertificateDate();

  return (
    <span
      aria-label={sentence(facts)}
      className={cn("certificate-drawing", className)}
      data-slot="certificate-drawing"
      role="img"
    >
      <span aria-hidden="true" className="certificate-paper">
        <AwardIcon />

        <span className="certificate-kind">
          {t({
            description: "The kind of document, above the learner's name on a certificate.",
            message: "Certificate of completion",
          })}
        </span>

        {facts.recipientName ? (
          <span className="certificate-name line-clamp-2 text-balance">{facts.recipientName}</span>
        ) : (
          <span className="certificate-rule" />
        )}

        <span className="certificate-title line-clamp-2">{certificateName(facts)}</span>

        <span className="certificate-date font-mono tabular-nums">
          {date.long(facts.completedOn)}
        </span>
      </span>
    </span>
  );
}
