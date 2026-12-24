"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { CertificateDetails } from "@zoonk/learn/certificates/certificate-details";
import {
  useCertificateDate,
  useCertificateName,
} from "@zoonk/learn/certificates/certificate-labels";
import {
  CertificateCovered,
  CertificateMeaning,
} from "@zoonk/learn/certificates/certificate-meaning";
import {
  CertificateOwnerActions,
  CertificatePaper,
  CertificateVerified,
  SchoolCertificateActions,
} from "@zoonk/learn/certificates/certificate-page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { saveCertificateNameAction } from "@zoonk/learner-web/components/learn/certificate-actions";
import { BackLink } from "@zoonk/ui/components/page-top";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { type CertificateLinks } from "@zoonk/utils/certificate-links";
import { useExtracted } from "next-intl";
import { CertificatePrint } from "./certificate-print";

/** A date never breaks across two lines. */
function keepWhole(chunks: React.ReactNode) {
  return <span className="whitespace-nowrap">{chunks}</span>;
}

/** The owner's way back to their list; a visitor has none. */
function OwnerBack() {
  const t = useExtracted();
  const parent = t("Certificates");

  return (
    <div className="st-certificate-back">
      <BackLink
        aria-label={t("Back to {page}", { page: parent })}
        render={<LearnLink href="/certificates" />}
      >
        {parent}
      </BackLink>
    </div>
  );
}

/** Who finished what: a learner who hasn't given their name yet leaves only what they finished. */
function CertificateHeadline({ facts }: { facts: CertificateFacts }) {
  const t = useExtracted();
  const certificate = useCertificateName()(facts);

  return (
    <Headline as="h1" size="hero">
      {facts.recipientName
        ? t.rich("{name} completed <em>{certificate}</em>", {
            certificate,
            em,
            name: facts.recipientName,
          })
        : certificate}
    </Headline>
  );
}

export function CertificateView({
  facts,
  figures,
  links,
  owner,
}: {
  facts: CertificateFacts;
  /** The characters around the sheet, drawn on the server. */
  figures: React.ReactNode;
  links: CertificateLinks;
  owner: boolean;
}) {
  const t = useExtracted();
  const date = useCertificateDate();
  const ownerActions = owner ? { saveName: saveCertificateNameAction } : null;

  return (
    <>
      <Field first tone="sky">
        <div className="st-wrap st-center st-certificate-top">
          {owner && <OwnerBack />}
          <CertificateVerified className="mb-5" />
          <CertificateHeadline facts={facts} />
          <p className="st-lead">
            {t.rich("Certificate of completion, issued on <whole>{date}</whole>.", {
              date: date.long(facts.completedOn),
              whole: keepWhole,
            })}
          </p>
        </div>
        <div className="st-certificate">
          {figures}
          <div className="st-certificate-sheet">
            <CertificatePaper facts={facts} links={links} />
          </div>
        </div>
      </Field>

      <Field tone="paper">
        <div className="st-wrap st-room st-certificate-facts">
          <div>
            <CertificateMeaning facts={facts} />
            <CertificateCovered facts={facts} />
          </div>
          <div className="flex flex-col gap-8">
            {ownerActions && (
              <CertificateOwnerActions facts={facts} links={links} owner={ownerActions} />
            )}
            {/* A student's is printed at school, with their whole name. */}
            {facts.school && !facts.school.isStudents && <SchoolCertificateActions links={links} />}
            <CertificateDetails facts={facts} links={links} owner={ownerActions} />
          </div>
        </div>
      </Field>

      <CertificatePrint src={links.imageUrls.print} />
    </>
  );
}
