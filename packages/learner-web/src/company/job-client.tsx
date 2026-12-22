"use client";

import { type BrandOpeningView } from "@zoonk/core/brands/openings/contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { GateWords } from "@zoonk/learn/_components/subscribe-gate";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Fact, FactList, StepScreen } from "@zoonk/learn/company/step-screen";
import { GoalErrorMessage } from "@zoonk/learn/onboarding/entry/goal-error";
import { type GoalError, useStartError } from "@zoonk/learn/onboarding/goal-errors";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { useRouter } from "../i18n/navigation";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { CompanyHomeLink } from "./company-home-link";
import { getConsentPath } from "./consent-path";
import { prepareForJobAction } from "./job-actions";

/** What stopped the plan. A job the company closed meanwhile shows as closed. */
type Stop = { error: GoalError; kind: "error" } | { kind: "closed" | "subscribe" };

function useStartPlan({ companySlug, jobSlug }: { companySlug: string; jobSlug: string }) {
  const t = useExtracted();
  const router = useRouter();
  const locale = useAppLocale();
  const startError = useStartError();
  const [stop, setStop] = useState<Stop | null>(null);
  const [busy, startTransition] = useTransition();

  const start = () =>
    startTransition(async () => {
      setStop(null);

      const { data } = await safeAsync(() =>
        noteAppWrite(
          prepareForJobAction({
            companySlug,
            jobSlug,
            language: locale,
            timeZone: getLocalTimeZone(),
          }),
        ),
      );

      const outcome = data ?? ({ status: "failed" } as const);

      switch (outcome.status) {
        case "started":
          router.push("/today");
          return;
        case "consentNeeded": {
          const next = `/b/${companySlug}/jobs/${jobSlug}`;
          globalThis.location.assign(getConsentPath({ companySlug, locale, next }));
          return;
        }
        case "closed":
          setStop({ kind: "closed" });
          return;
        case "subscriptionNeeded":
          setStop({ kind: "subscribe" });
          return;
        case "failed": {
          const message = t("We couldn’t start your plan. Try again.");
          setStop({ error: { message, needsAccount: false }, kind: "error" });
          return;
        }
        case "limitReached":
        case "needsAccount":
        case "signUpRequired":
        case "slowDown":
          setStop({ error: startError(outcome), kind: "error" });
          return;
        default:
          outcome satisfies never;
      }
    });

  return { busy, start, stop };
}

/** The bar's main action: prepare, or the one thing that has to come first. */
function PrepareAction({
  busy,
  onPrepare,
  stop,
  upgradeHref,
}: {
  busy: boolean;
  onPrepare: () => void;
  stop: Stop | null;
  upgradeHref: string;
}) {
  const t = useExtracted();
  const signUpHref = useSignUpHref();
  const className = "grow lg:grow-0";

  if (stop?.kind === "subscribe") {
    return (
      <EnterLink className={className} href={upgradeHref} link={DocumentLink} size="lg">
        {t("Subscribe")}
      </EnterLink>
    );
  }

  if (stop?.kind === "error" && stop.error.needsAccount) {
    return (
      <EnterLink className={className} href={signUpHref} link={DocumentLink} size="lg">
        {t("Create a free account")}
      </EnterLink>
    );
  }

  return (
    <EnterButton busy={busy} className={className} onClick={onPrepare} size="lg">
      {t({
        description: "The button on a company's job that makes a short plan to get ready for it.",
        message: "Prepare for it",
      })}
    </EnterButton>
  );
}

function StopNote({ stop }: { stop: Stop | null }) {
  const t = useExtracted();

  if (stop?.kind === "subscribe") {
    return (
      <div role="alert">
        <GateWords
          line={t({
            description:
              "Under a company's job, when preparing for it takes the person's own subscription. Never name the plan: only the verb subscribe.",
            message: "Subscribe to prepare for this job.",
          })}
        />
      </div>
    );
  }

  return stop?.kind === "error" ? <GoalErrorMessage error={stop.error} /> : null;
}

function JobFacts({ job }: { job: BrandOpeningView }) {
  const t = useExtracted();

  return (
    (job.place || job.team) && (
      <FactList>
        {job.place && (
          <Fact label={t({ description: "Over the place a job is in.", message: "Where" })}>
            {job.place}
          </Fact>
        )}
        {job.team && (
          <Fact
            label={t({
              description: "Over the team of a company that a job is in, such as “Support”.",
              message: "Team",
            })}
          >
            {job.team}
          </Fact>
        )}
      </FactList>
    )
  );
}

function JobWork({ asks }: { asks: readonly string[] }) {
  const t = useExtracted();

  return (
    asks.length > 0 && (
      <PageSection>
        <PageSectionTitle className="text-base">
          {t({
            description: "Over the main things someone would do in a company's job.",
            message: "What you’d do",
          })}
        </PageSectionTitle>
        <ListGroup>
          {asks.map((ask) => (
            <ListRow key={ask}>
              <ListRowContent>
                <ListRowTitle>{ask}</ListRowTitle>
              </ListRowContent>
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

/** One of a company's jobs, the same on its own site and on zoonk.com: apply, or get ready for it. */
export function JobClient({
  companySlug,
  job,
  upgradeHref,
}: {
  companySlug: string;
  job: BrandOpeningView;
  /** Where to subscribe when the company doesn't pay for this. */
  upgradeHref: string;
}) {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const { busy, start, stop } = useStartPlan({ companySlug, jobSlug: job.slug });
  const isOpen = job.isOpen && stop?.kind !== "closed";

  const actions = isOpen && (
    <>
      <a
        className={buttonVariants({ className: "shrink-0", size: "lg", variant: "outline" })}
        href={job.applyUrl}
        rel="noopener"
      >
        {t({
          description: "The button that opens a company's own page to apply for a job.",
          message: "Apply",
        })}
      </a>
      <PrepareAction busy={busy} onPrepare={start} stop={stop} upgradeHref={upgradeHref} />
    </>
  );

  return (
    <StepScreen
      actions={actions}
      mark={<CompanyHomeLink />}
      note={stop && <StopNote stop={stop} />}
      title={job.title}
    >
      <JobFacts job={job} />
      <JobWork asks={job.asks} />
      <p className="text-muted-foreground text-sm">
        {isOpen
          ? t({
              description:
                "Under a company's job, before someone makes a plan to get ready for it. {company} is its name.",
              message: "{company} can see that you’re preparing.",
              values: { company: company?.name ?? "" },
            })
          : t({
              description: "In a company's job that no longer takes applications.",
              message: "This job is closed.",
            })}
      </p>
    </StepScreen>
  );
}
