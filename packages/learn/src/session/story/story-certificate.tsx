"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { BlankCertificateSheet } from "../../certificates/certificate-blank-sheet";
import { useCertificateName, useCertificateSentence } from "../../certificates/certificate-labels";
import { CertificateSheet } from "../../certificates/certificate-sheet";
import { useLevelName } from "../../course/use-level-name";
import { useStoryHost } from "./story-host";

const SHEET_CLASS =
  "mb-4 w-80 max-w-full lg:w-96 [@media(height<36em)]:mb-0 [@media(height<36em)]:w-40";

/** A certificate whose facts this result didn't carry: its shape, with no name it can't vouch for. */
function UnnamedSheet() {
  return (
    <span
      className={cn(
        "border-border bg-card flex aspect-297/210 flex-col items-center justify-center gap-3.5 rounded-xl border shadow-sm",
        SHEET_CLASS,
      )}
      data-slot="story-certificate"
    >
      <span className="bg-foreground text-background flex size-14 items-center justify-center rounded-full">
        <AwardIcon aria-hidden="true" className="size-7" />
      </span>
    </span>
  );
}

/** The certificate itself, as a story screen's object. */
export function StageCertificate({
  arrives = false,
  facts,
}: {
  arrives?: boolean;
  facts: OwnedCertificateFacts | null;
}) {
  const sentence = useCertificateSentence();
  const links = useStoryHost()?.certificateLinks;
  const open = facts && !facts.locked && links ? links(facts) : null;

  if (!facts) {
    return <UnnamedSheet />;
  }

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

export function useCertificateWords(facts: OwnedCertificateFacts | null): {
  label: string | null;
  title: string;
} {
  const t = useExtracted();
  const certificateName = useCertificateName();
  const levelName = useLevelName();

  if (!facts) {
    return { label: null, title: t("Certificate earned") };
  }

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
