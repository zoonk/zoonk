"use client";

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
import { GoalErrorMessage } from "@zoonk/learn/onboarding/entry/goal-error";
import { type GoalError, useGoalLimitError } from "@zoonk/learn/onboarding/goal-errors";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { Link, useRouter } from "../i18n/navigation";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { getConsentPath } from "./consent-path";
import { prepareForJobAction } from "./job-actions";

/** What stopped the plan. A job the company closed meanwhile shows as closed. */
export type Stop =
  | { error: GoalError; kind: "error" }
  | { hasOpenJobs: boolean; kind: "closed" }
  | { kind: "subscribe" };

export function useStartPlan({ companySlug, jobSlug }: { companySlug: string; jobSlug: string }) {
  const t = useExtracted();
  const router = useRouter();
  const locale = useAppLocale();
  const limitError = useGoalLimitError();
  const [stop, setStop] = useState<Stop | null>(null);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();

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
        case "failed": {
          const message = t("We couldn’t start your plan. Try again.");
          setStop({ error: { message, needsAccount: false }, kind: "error" });
          return;
        }
        case "limitReached":
          setStop({ error: limitError(outcome), kind: "error" });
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

  if (stop?.kind === "error" && stop.error.needsAccount) {
    return (
      <EnterLink className={className} href={signUpHref} link={DocumentLink} size="lg">
        {t("Create a free account")}
      </EnterLink>
    );
  }

  return (
    <EnterButton busy={busy} className={className} onClick={onPrepare} size="lg">
      {children}
    </EnterButton>
  );
}

/** Over a job's actions: what starting means for the person, or what stopped it. */
export function JobNote({
  companyName,
  isPaidByCompany,
  stop,
}: {
  companyName: string;
  isPaidByCompany: boolean;
  stop: Stop | null;
}) {
  const t = useExtracted();

  if (stop?.kind === "error") {
    return <GoalErrorMessage error={stop.error} />;
  }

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

  return (
    <p className="text-muted-foreground text-sm">
      {isPaidByCompany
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
  );
}

/** What the job asks for, under the words that fit where it shows. */
export function JobWork({ asks, title }: { asks: readonly string[]; title: string }) {
  return (
    asks.length > 0 && (
      <PageSection>
        <PageSectionTitle className="text-base">{title}</PageSectionTitle>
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
