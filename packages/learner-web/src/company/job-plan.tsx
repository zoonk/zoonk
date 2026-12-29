"use client";

import { type BrandOpeningView } from "@zoonk/core/brands/openings/contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { received } from "@zoonk/learn/_components/live-limit";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { GateWords } from "@zoonk/learn/_components/subscribe-gate";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type GoalLimit, needsAccountFor } from "@zoonk/learn/onboarding/onboarding-actions";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { Link, useRouter } from "../i18n/navigation";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { getConsentPath } from "./consent-path";
import { prepareForJobAction } from "./job-actions";

/** Only after the API refuses a plan, so nobody who just reads a job downloads it. */
const JobLimitNote = dynamic(() => import("./job-limit-note"));

/** What stopped the plan. A job the company closed meanwhile shows as closed. */
export type Stop =
  | { kind: "failed" }
  | { kind: "limit"; limit: GoalLimit }
  | { hasOpenJobs: boolean; kind: "closed" }
  | { kind: "subscribe" };

export function useStartPlan({ companySlug, jobSlug }: { companySlug: string; jobSlug: string }) {
  const router = useRouter();
  const locale = useAppLocale();
  const [stop, setStop] = useState<Stop | null>(null);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();

  /** `chosen` is the opening in the place someone picked, for a job in several. */
  const start = (chosen = jobSlug) =>
    startTransition(async () => {
      setStop(null);

      const { data } = await safeAsync(() =>
        noteAppWrite(
          prepareForJobAction({
            companySlug,
            jobSlug: chosen,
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
          const next = `/b/${companySlug}/jobs/${chosen}`;
          leave(getConsentPath({ companySlug, locale, next }));
          return;
        }
        case "closed":
          setStop({ hasOpenJobs: outcome.hasOpenJobs, kind: "closed" });
          return;
        case "gone":
          setStop({ hasOpenJobs: false, kind: "closed" });
          return;
        case "subscriptionNeeded":
          setStop({ kind: "subscribe" });
          return;
        case "failed":
          setStop({ kind: "failed" });
          return;
        case "limitReached":
          setStop({ kind: "limit", limit: received(outcome) });
          return;
        default:
          outcome satisfies never;
      }
    });

  return { busy: asking || leaving, start, stop };
}

/** The bar's main action: prepare, or the one thing that has to come first. */
export function PrepareAction({
  busy,
  children,
  onPrepare,
  stop,
  upgradeHref,
}: {
  busy: boolean;
  children: React.ReactNode;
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

  if (stop?.kind === "limit" && needsAccountFor(stop.limit.reason)) {
    return (
      <EnterLink className={className} href={signUpHref} link={DocumentLink} size="lg">
        {t("Create a free account")}
      </EnterLink>
    );
  }

  return (
    <EnterButton busy={busy} className={className} onClick={() => onPrepare()} size="lg">
      {children}
    </EnterButton>
  );
}

function StopNote({ stop }: { stop: Exclude<Stop, { kind: "closed" }> }) {
  const t = useExtracted();

  if (stop.kind === "limit") {
    return <JobLimitNote limit={stop.limit} />;
  }

  return stop.kind === "failed" ? (
    <ChangeSaveError>{t("We couldn’t start your plan. Try again.")}</ChangeSaveError>
  ) : (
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

/**
 * Over a job's actions: who pays and what the company learns if someone prepares, then what stopped
 * the plan. A company that doesn't subscribe sees nobody, so there's nothing to say.
 */
export function JobNote({
  companyName,
  job,
  stop,
}: {
  companyName: string;
  job: Pick<BrandOpeningView, "isPaidByCompany" | "isSharedWithCompany">;
  stop: Stop | null;
}) {
  const t = useExtracted();

  if (stop) {
    return stop.kind !== "closed" && <StopNote stop={stop} />;
  }

  return (
    job.isSharedWithCompany && (
      <p className="text-muted-foreground text-sm">
        {job.isPaidByCompany
          ? t({
              description:
                "Over the button that makes a plan to get ready for a company's job, when the company pays for the lessons. {company} is its name.",
              message: "{company} pays for your lessons and will see that you’re preparing.",
              values: { company: companyName },
            })
          : t({
              description:
                "Over the button that makes a plan to get ready for a company's job. {company} is its name.",
              message: "{company} will see that you’re preparing.",
              values: { company: companyName },
            })}
      </p>
    )
  );
}

export function ClosedJobNote() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm" role="status">
      {t({
        description: "In a company's job that no longer takes applications.",
        message: "This job is closed.",
      })}
    </p>
  );
}

/** A closed job's way on, in the place of its plan. */
export function OpenJobsLink({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <EnterLink className="grow lg:grow-0" href={href} link={Link} size="lg">
      {t({
        description: "The button on a closed job that shows the company's other jobs.",
        message: "See open jobs",
      })}
    </EnterLink>
  );
}
