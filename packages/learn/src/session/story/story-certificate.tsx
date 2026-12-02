"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { DrawnCertificate } from "../../certificates/certificate-drawing";
import { useLevelName } from "../../course/use-level-name";

const SHEET_CLASS =
  "mb-4 w-80 max-w-full lg:w-96 [@media(height<36em)]:mb-0 [@media(height<36em)]:w-40";

/**
 * The certificate as a story screen's object: drawn, so the learner's name, what it certifies and
 * the day read at the stage's size, the same for every learner. "View" opens the real sheet.
 */
export function StageCertificate({
  arrives = false,
  facts,
}: {
  arrives?: boolean;
  facts: OwnedCertificateFacts;
}) {
  return (
    <span
      className={cn("block", SHEET_CLASS, arrives && "animate-settle [--settle-from:0.92]")}
      data-slot="story-certificate"
    >
      <DrawnCertificate
        className="shadow-[0_18px_40px_-18px_oklch(0_0_0/22%),inset_0_0_0_1px_var(--sheet-line)] dark:shadow-none"
        facts={facts}
      />
    </span>
  );
}

/** The sheet says whose it is and what it certifies, so the screen's words say only what finished. */
export function useCertificateTitle(facts: OwnedCertificateFacts): string {
  const t = useExtracted();
  const levelName = useLevelName();

  if (facts.kind === "languageLevel") {
    return t("{level} complete!", { level: facts.level ?? "" });
  }

  return facts.courseLevel
    ? t("{level} complete!", { level: levelName(facts.courseLevel) })
    : t("Course complete!");
}
