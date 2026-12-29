"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { type CertificateLinks, formatCertificateCode } from "@zoonk/utils/certificate-links";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { useLevelName } from "../course/use-level-name";
import { CertificateLinkCopy } from "./certificate-copy-button";
import { useCertificateDate, useStudyTime } from "./certificate-labels";
import { CertificateNameDialog } from "./certificate-name";
import { type CertificateOwner } from "./certificate-page";

function DetailRow({
  children,
  className,
  label,
  layout = "inline",
  mono,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
  layout?: "inline" | "stacked";
  mono?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex",
        layout === "stacked"
          ? "flex-col gap-1.5 text-xs"
          : "border-border text-compact min-h-11 items-baseline justify-between gap-4 border-t py-3",
        className,
      )}
    >
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd
        className={cn(
          "min-w-0",
          layout === "inline" && "text-end",
          mono ? "font-mono text-xs tabular-nums" : "font-medium",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

function useFactRows(facts: CertificateFacts) {
  const t = useExtracted();
  const format = useFormatter();
  const date = useCertificateDate();
  const studyTime = useStudyTime();
  const levelName = useLevelName();

  const rows = [
    facts.school?.name
      ? {
          label: t({
            description: "A certificate's fact: the school that gave it to its teacher or student.",
            id: "certificateSchool",
            message: "School",
          }),
          mono: false,
          value: facts.school.name,
        }
      : null,
    facts.courseLevel && {
      label: t("Level"),
      mono: false,
      value: levelName(facts.courseLevel, facts.audience),
    },
    {
      label: t({
        description:
          "[certificate-fact] A certificate's fact: the day the learner finished the course or level.",
        message: "Completed",
      }),
      mono: true,
      value: date.long(facts.completedOn),
    },
    facts.testedAt
      ? {
          label: t({
            description:
              "[certificate-fact] A certificate's fact: the day its owner passed the level's test.",
            message: "Test passed",
          }),
          mono: true,
          value: date.long(facts.testedAt.slice(0, facts.completedOn.length)),
        }
      : null,
    facts.lessonsStudied
      ? { label: t("Lessons studied"), mono: true, value: format.number(facts.lessonsStudied) }
      : null,
    facts.lessonsTestedOut
      ? { label: t("Passed by test"), mono: true, value: format.number(facts.lessonsTestedOut) }
      : null,
    facts.minutes
      ? {
          label: t({
            description:
              "[certificate-workload] Estimated study time for the lessons covered by the certificate.",
            message: "Study time",
          }),
          mono: true,
          value: studyTime({ minutes: facts.minutes, school: facts.school }),
        }
      : null,
    { label: t("Certificate ID"), mono: true, value: formatCertificateCode(facts.code) },
  ];

  return rows.filter((row) => typeof row === "object" && row !== null);
}

function OwnerNameRow({ facts, owner }: { facts: CertificateFacts; owner: CertificateOwner }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  if (!facts.recipientName) {
    return null;
  }

  return (
    <DetailRow
      label={t({
        description:
          "[recipient-full-name] Labels the learner's full name, as their certificates print it",
        id: "certificateRecipientName",
        message: "Name",
      })}
    >
      {facts.recipientName}
      <Button
        aria-haspopup="dialog"
        className="ml-2 font-medium"
        onClick={() => setOpen(true)}
        variant="link"
      >
        {t("Change")}
      </Button>
      <CertificateNameDialog
        current={facts.recipientName}
        onOpenChange={setOpen}
        open={open}
        save={owner.saveName}
      />
    </DetailRow>
  );
}

export function CertificateLinkRow({
  layout,
  url,
}: {
  layout?: "inline" | "stacked";
  url: string;
}) {
  const t = useExtracted();

  return (
    <DetailRow
      // Centers its taller Copy button, so the row stays as tall as the others.
      className={layout === "stacked" ? undefined : "items-center py-1.5"}
      label={t("Link")}
      layout={layout}
    >
      <CertificateLinkCopy url={url} />
    </DetailRow>
  );
}

/** Also the picture's text equivalent: everything the certificate says, as text. */
export function CertificateDetails({
  facts,
  links,
  owner,
}: {
  facts: CertificateFacts;
  links: CertificateLinks;
  owner: CertificateOwner | null;
}) {
  const t = useExtracted();
  const rows = useFactRows(facts);

  return (
    <section aria-labelledby="certificate-details" className="flex flex-col">
      <h2 className="pb-1.5 text-sm font-semibold" id="certificate-details">
        {t("Details")}
      </h2>
      <dl className="flex flex-col">
        {owner && <OwnerNameRow facts={facts} owner={owner} />}
        {rows.map((row) => (
          <DetailRow key={row.label} label={row.label} mono={row.mono}>
            {row.value}
          </DetailRow>
        ))}
        {owner && <CertificateLinkRow url={links.url} />}
      </dl>
      {owner && (
        <p className="text-muted-foreground border-border border-t pt-2.5 text-xs">
          {t("Anyone with the link can see this certificate.")}
        </p>
      )}
    </section>
  );
}
