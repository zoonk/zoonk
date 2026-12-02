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

/**
 * An earned certificate is white paper in dark mode too, as its picture is, so it carries its own
 * ink. One still ahead is drawn on the page's gray, with lines where the name and the date will go.
 */
const TONE = {
  ahead:
    "bg-muted [--sheet-ink:var(--color-foreground)] [--sheet-line:var(--color-border)] [--sheet-mark:var(--color-faint)] [--sheet-muted:var(--color-muted-foreground)] [--sheet-rule:var(--color-surface-3)]",
  earned:
    "bg-white [--sheet-ink:#121214] [--sheet-line:rgb(0_0_0/13%)] [--sheet-mark:#4b95e5] [--sheet-muted:#64646b] [--sheet-rule:rgb(0_0_0/13%)] dark:outline-1 dark:-outline-offset-1 dark:outline-[oklch(1_0_0/10%)]",
} as const;

const RULE_CLASS = "block rounded-full bg-(--sheet-rule)";

/**
 * A certificate as a drawing: the seal, whose it is, what it certifies and the day, inside a frame.
 * Everything scales with the sheet's width, so a row's thumbnail and a full page draw the same
 * sheet. `name` and `date` are null where they aren't known yet, and a line holds their place.
 */
export function CertificateDrawing({
  className,
  date,
  label,
  name,
  title,
  tone = "earned",
}: {
  className?: string;
  date: string | null;
  /** What a screen reader says for the whole sheet. */
  label: string;
  name: string | null;
  title: React.ReactNode;
  tone?: keyof typeof TONE;
}) {
  const t = useExtracted();

  return (
    <span
      aria-label={label}
      className={cn(
        "@container block aspect-297/210 w-full overflow-hidden rounded-md p-[3%] shadow-[inset_0_0_0_1px_var(--sheet-line)]",
        TONE[tone],
        className,
      )}
      data-slot="certificate-drawing"
      role="img"
    >
      <span
        aria-hidden="true"
        className="flex size-full flex-col items-center justify-center rounded-[1.5cqw] px-[6cqw] text-center text-(--sheet-ink) shadow-[inset_0_0_0_1px_var(--sheet-line)]"
      >
        <AwardIcon className="size-[10cqw] stroke-[1.5] text-(--sheet-mark)" />

        <span className="mt-[2.5cqw] text-[3.2cqw] leading-none font-medium text-(--sheet-muted)">
          {t({
            description: "The kind of document, above the learner's name on a certificate.",
            message: "Certificate of completion",
          })}
        </span>

        {name ? (
          <span className="mt-[2cqw] max-w-full truncate text-[7.5cqw] leading-[1.15] font-semibold tracking-[-0.03em]">
            {name}
          </span>
        ) : (
          <span className={cn(RULE_CLASS, "mt-[4.5cqw] mb-[2cqw] h-[2.4cqw] w-1/2")} />
        )}

        <span className="mt-[1.5cqw] line-clamp-2 max-w-full text-[4.4cqw] leading-tight font-medium text-balance">
          {title}
        </span>

        {date ? (
          <span className="mt-[3.5cqw] font-mono text-[3.2cqw] leading-none text-(--sheet-muted) tabular-nums">
            {date}
          </span>
        ) : (
          <span className={cn(RULE_CLASS, "mt-[4cqw] h-[2.4cqw] w-1/3")} />
        )}
      </span>
    </span>
  );
}

/**
 * A learner's own certificate, drawn: where its picture can't be shown (its owner needs a
 * subscription to open it) and where a screen celebrates it at a size its picture can't be read.
 */
export function DrawnCertificate({
  className,
  facts,
}: {
  className?: string;
  facts: Pick<
    CertificateFacts,
    "completedOn" | "courseLevel" | "kind" | "level" | "recipientName" | "targetLanguage" | "title"
  >;
}) {
  const certificateName = useCertificateName();
  const sentence = useCertificateSentence();
  const date = useCertificateDate();

  return (
    <CertificateDrawing
      className={className}
      date={date.long(facts.completedOn)}
      label={sentence(facts)}
      name={facts.recipientName}
      title={certificateName(facts)}
    />
  );
}
