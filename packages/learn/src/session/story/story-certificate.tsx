"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { BlankCertificateSheet } from "../../certificates/certificate-blank-sheet";
import { useCertificateName, useCertificateSentence } from "../../certificates/certificate-labels";
import { CertificateSheet } from "../../certificates/certificate-sheet";
import { useLevelName } from "../../course/use-level-name";
import { useStoryHost } from "./story-host";

const SHEET_CLASS =
  "mb-4 w-80 max-w-full lg:w-96 [@media(height<36em)]:mb-0 [@media(height<36em)]:w-40";

/** The certificate itself, as a story screen's object. */
export function StageCertificate({
  arrives = false,
  facts,
}: {
  arrives?: boolean;
  facts: OwnedCertificateFacts;
}) {
  const sentence = useCertificateSentence();
  const links = useStoryHost()?.certificateLinks;
  const open = !facts.locked && links ? links(facts) : null;

  return (
    <span
      className={cn("block", SHEET_CLASS, arrives && "animate-settle [--settle-from:0.92]")}
      data-slot="story-certificate"
    >
      {open ? (
        <CertificateSheet alt={sentence(facts)} images={open.imageUrls} loading="eager" />
      ) : (
        <BlankCertificateSheet facts={facts} />
      )}
    </span>
  );
}

export function useCertificateWords(facts: OwnedCertificateFacts): {
  label: string;
  title: string;
} {
  const t = useExtracted();
  const certificateName = useCertificateName();
  const levelName = useLevelName();

  if (facts.kind === "languageLevel") {
    return {
      label: certificateName(facts),
      title: t("{level} complete!", { level: facts.level ?? "" }),
    };
  }

  return {
    label: certificateName(facts),
    title: facts.courseLevel
      ? t("{level} complete!", { level: levelName(facts.courseLevel) })
      : t("Course complete!"),
  };
}
