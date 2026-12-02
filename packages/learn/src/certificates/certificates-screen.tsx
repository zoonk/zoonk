"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@zoonk/ui/components/empty";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { type CertificateLinks, getCertificatePath } from "@zoonk/utils/certificate-links";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import { useFormatProgressShare } from "../_utils/percent";
import { LearnLink } from "../learn-link";
import { GoalCountryName } from "../shell/goal-mark";
import { LearnPageBar } from "../shell/learn-bar";
import { BlankCertificateSheet } from "./certificate-blank-sheet";
import {
  useCertificateDate,
  useCertificateRowName,
  useCertificateSentence,
} from "./certificate-labels";
import { CertificateSheet } from "./certificate-sheet";

/** `links` is null exactly when its owner needs a subscription to open it. */
export type ListedCertificate = { facts: OwnedCertificateFacts; links: CertificateLinks | null };

/** A goal that can still earn a certificate: a course by finishing its plan, a language by levels. */
export type CertificateUpNext = {
  goal: {
    displayName: string;
    languageFlag: string | null;
    targetLanguage: string | null;
    targetRegion: string | null;
  };
  id: string;
  /** The day the plan is set to finish, when it has one. */
  endDate: string | null;
  /** The plan's share of lessons done, 0 to 1; null for a language. */
  progress: number | null;
};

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
      prefetch="intent"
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
          <BlankCertificateSheet className="rounded-sm lg:rounded-xl" facts={facts} />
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

const SMALLEST_SHOWN_SHARE = 0.01;

/** A begun plan reads at least 1%, and its meter shows a sliver. */
function shownShare(share: number): number {
  return share > 0 ? Math.max(share, SMALLEST_SHOWN_SHARE) : 0;
}

/** The certificate a goal will earn, drawn blank with its name, over how much of its plan is done. */
function NextCertificate({ item }: { item: CertificateUpNext }) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();
  const date = useCertificateDate();

  return (
    <li className="flex flex-col gap-4">
      <span
        className="bg-muted text-muted-foreground flex aspect-297/210 w-full flex-col items-center justify-center gap-3 rounded-xl p-[3%] shadow-[inset_0_0_0_1px_var(--color-border)]"
        data-slot="next-certificate"
      >
        <span className="flex size-full flex-col items-center justify-center gap-3 rounded-lg px-6 text-center shadow-[inset_0_0_0_1px_var(--color-border)]">
          <AwardIcon aria-hidden="true" className="text-faint size-8 stroke-[1.5]" />
          <span className="text-foreground/80 text-xl font-semibold tracking-[-0.01em] text-balance sm:text-2xl">
            {item.goal.displayName}
            <GoalCountryName goal={item.goal} />
          </span>
          <span aria-hidden="true" className="flex w-full flex-col items-center gap-3 pt-1">
            <span className="bg-surface-3 h-2 w-1/2 rounded-full" />
            <span className="bg-surface-3 h-2 w-1/3 rounded-full" />
          </span>
        </span>
      </span>

      {item.progress !== null && (
        <div className="flex flex-col gap-3">
          <p className="flex items-end justify-between gap-3">
            <BigQuantity className="text-4xl">
              {t({
                description:
                  "Under the certificate a learner is working toward: how much of their plan is done, such as “12% of your plan”.",
                message: "{share} of your plan",
                values: { share: formatShare(shownShare(item.progress)) },
              })}
            </BigQuantity>
            {item.endDate && (
              <span className="text-muted-foreground mb-1 font-mono text-sm tabular-nums">
                {date.short(item.endDate)}
              </span>
            )}
          </p>
          <Meter className="h-2">
            <MeterFill className="bg-success" share={shownShare(item.progress)} />
          </Meter>
        </div>
      )}
    </li>
  );
}

function EmptyCertificates({ upNext }: { upNext: CertificateUpNext[] }) {
  const t = useExtracted();

  if (upNext.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AwardIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{t("No certificates yet")}</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ul
      aria-label={t("Your next certificate")}
      className="flex w-full max-w-xl flex-col gap-12"
    >
      {upNext.map((item) => (
        <NextCertificate item={item} key={item.id} />
      ))}
    </ul>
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
  upNext,
}: {
  back: string;
  certificates: ListedCertificate[];
  continueHref: string;
  upNext: CertificateUpNext[];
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
          <EmptyCertificates upNext={upNext} />
        ) : (
          <CertificateList certificates={certificates} />
        )}
      </DetailContent>
    </DetailLayout>
  );
}
