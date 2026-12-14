"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { type CertificateLinks, getCertificatePath } from "@zoonk/utils/certificate-links";
import { ContrastIcon, FlagIcon, TrophyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { LearnLink } from "../learn-link";
import { LearnPageBar } from "../shell/learn-bar";
import { DrawnCertificate } from "./certificate-drawing";
import {
  useCertificateDate,
  useCertificateRowName,
  useCertificateSentence,
} from "./certificate-labels";
import { CertificateSheet } from "./certificate-sheet";

/** `links` is null exactly when its owner needs a subscription to open it. */
export type ListedCertificate = { facts: OwnedCertificateFacts; links: CertificateLinks | null };

const LIST_ID = "certificates-list";

/** One without a subscription opens its page by its code, where the gate stands: the same row. */
function CertificateItem({ facts, links }: ListedCertificate) {
  const rowName = useCertificateRowName();
  const sentence = useCertificateSentence();
  const date = useCertificateDate();
  const { level, name } = rowName(facts);

  return (
    <LearnLink
      className="group press focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg py-2.5 outline-none [--press-scale:0.99] focus-visible:ring-[3px] lg:flex-col lg:items-stretch lg:py-0"
      href={links?.path ?? getCertificatePath(facts.code)}
    >
      <span className="w-18 shrink-0 lg:w-full">
        {links ? (
          <CertificateSheet
            alt={sentence(facts)}
            className="lg:rounded-xl"
            loading="lazy"
            images={links.imageUrls}
            variant="thumb"
          />
        ) : (
          <DrawnCertificate className="rounded-sm lg:rounded-xl" facts={facts} />
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="group-hover:decoration-input text-sm leading-snug font-medium tracking-[-0.01em] group-hover:underline group-hover:underline-offset-4">
          {name}
        </span>
        <span className="text-muted-foreground text-xs">
          {level && `${level} · `}
          <span className="tabular-nums">{date.short(facts.completedOn)}</span>
        </span>
      </span>

      <span className="contents lg:hidden">
        <RowChevron />
      </span>
    </LearnLink>
  );
}

function CertificateList({ certificates }: { certificates: ListedCertificate[] }) {
  const t = useExtracted();

  return (
    <ul
      aria-label={t("Certificates")}
      className="divided-rows flex flex-col lg:grid lg:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] lg:gap-x-6 lg:gap-y-7 lg:[&>li]:border-0"
      id={LIST_ID}
    >
      {certificates.map((certificate) => (
        <li key={certificate.facts.code}>
          <CertificateItem {...certificate} />
        </li>
      ))}
    </ul>
  );
}

export function CertificateRequirements() {
  const t = useExtracted();

  const requirements = [
    { icon: <FlagIcon />, title: t("Finish a level or plan") },
    {
      detail: t("Lessons you test out of don’t count as studied."),
      icon: <ContrastIcon />,
      title: t("Study at least half the lessons"),
    },
    { icon: <TrophyIcon />, title: t("Win the required challenges") },
  ];

  return (
    <ListGroup as="ul">
      {requirements.map(({ icon, title, detail }) => (
        <li key={title}>
          <ListRow>
            <ListRowLeading>
              <ListRowIcon>{icon}</ListRowIcon>
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
              {detail && <ListRowDescription>{detail}</ListRowDescription>}
            </ListRowContent>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

export function CertificatesHeader() {
  const t = useExtracted();

  return (
    <DetailHero>
      <DetailHeroText>
        <DetailTitle>{t("Certificates")}</DetailTitle>
      </DetailHeroText>
    </DetailHero>
  );
}

export function CertificatesBar({ back }: { back: string }) {
  const t = useExtracted();
  return <LearnPageBar back={{ href: back }} root title={t("Certificates")} />;
}

export function CertificatesScreen({
  back,
  certificates,
  continueHref,
}: {
  back: string;
  certificates: ListedCertificate[];
  continueHref: string;
}) {
  const t = useExtracted();
  const empty = certificates.length === 0;

  return (
    <DetailLayout
      bar={<CertificatesBar back={back} />}
      bottomBar={
        empty && (
          <BottomBar>
            <BottomBarActions>
              <EnterLink href={continueHref}>{t("Continue learning")}</EnterLink>
            </BottomBarActions>
          </BottomBar>
        )
      }
      className="flex-1"
      data-slot="certificates"
    >
      <CertificatesHeader />

      <DetailContent className="flex-1">
        {empty ? (
          <PageSection aria-labelledby="certificate-requirements">
            <PageSectionHeader>
              <PageSectionTitle id="certificate-requirements">
                {t("No certificates yet")}
              </PageSectionTitle>
            </PageSectionHeader>
            <CertificateRequirements />
          </PageSection>
        ) : (
          <CertificateList certificates={certificates} />
        )}
      </DetailContent>
    </DetailLayout>
  );
}
