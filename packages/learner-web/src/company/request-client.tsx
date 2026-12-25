"use client";

import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { RequestFacts, RequestProducts } from "@zoonk/learn/company/request-facts";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-failure-notice";
import { FollowedRun } from "@zoonk/learn/generation/generation-follower";
import { type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { useRefreshUntilShown } from "@zoonk/learn/generation/use-refresh-until-shown";
import { GoalErrorAlert, GoalErrorMessage } from "@zoonk/learn/onboarding/entry/goal-error";
import {
  type GoalError,
  useGoalLimitError,
  useStartError,
} from "@zoonk/learn/onboarding/goal-errors";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { usePathname, useRouter } from "../i18n/navigation";
import { getLoginPath } from "../lib/auth/login-href";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { CompanyHomeLink } from "./company-home-link";
import { readCompanyRequest, retryCompanyRequest, startCompanyPlan } from "./company-request";
import { getConsentPath } from "./consent-path";
import { ProblemStart } from "./problem-start";
import { RequestActions } from "./request-actions";
import { findSentRequest } from "./sent-request";

/** How long a finished reading may take to show before the wait ends. */
const SHOWS_WITHIN_MS = 60_000;

/** A request opened from its address, before anything of it is known. */
const UNREAD_REQUEST: BrandRequestView = {
  answer: null,
  company: { color: null, domain: null, logo: null, name: "", slug: "" },
  fileLine: null,
  files: [],
  generationId: null,
  goalId: null,
  id: "",
  language: "en",
  need: null,
  products: [],
  status: "reading",
  words: "",
};

function useRequestTitle(request: BrandRequestView): string {
  const t = useExtracted();
  const { company } = useLearnerSite();
  const { files, status } = request;

  switch (status) {
    case "helps":
      return t({
        description:
          "Title over what we understood from what a person wrote or sent to a company: their goal, what we saw in their file and the products that help.",
        message: "Here’s what we understood",
      });
    case "beyond":
      return t({
        description:
          "Title when nothing a company makes helps with what a person wants. {company} is its name, like “Halden Bikes”.",
        message: "This one goes beyond {company}",
        values: { company: company?.name ?? "" },
      });
    case "unclear":
      return t({
        description:
          "Title over the box when what a person wrote or sent doesn't say what they want to do.",
        message: "What do you want to be able to do?",
      });
    case "unsafe":
      return t("We can’t help with this one");
    case "failed":
      return t("We couldn’t read this");
    case "reading":
      return files[0]?.kind === "photo"
        ? t({
            description: "Title while we look at the photo a person sent a company.",
            message: "Looking at your photo",
          })
        : t({
            description:
              "Title while we work out which of a company's products help with what a person wants.",
            message: "Finding what will help",
          });
    default:
      return status satisfies never;
  }
}

function useMarkFailed({ failed, onFailed }: { failed: boolean; onFailed: () => void }) {
  const markFailed = useEffectEvent(onFailed);

  useEffect(() => {
    if (failed) {
      markFailed();
    }
  }, [failed]);
}

/**
 * A lost connection says so, since the reading may still finish; one that stopped ends the wait. A
 * finished one is asked for until it shows, and when it can't be, trying again only asks once more.
 */
function ReadingProgress({
  onRead,
  onStopped,
  run: { failure, retry, status },
}: {
  onRead: () => Promise<void>;
  onStopped: () => void;
  run: GenerationRun;
}) {
  useMarkFailed({ failed: failure !== null && failure !== "connection", onFailed: onStopped });
  const shown = useRefreshUntilShown({ readyForMs: SHOWS_WITHIN_MS, refresh: onRead, status });

  if (failure === "connection") {
    return <GenerationFailureNotice failure={failure} retry={retry} />;
  }

  const canStop = status === "ready" && (shown.status === "failed" || shown.status === "timedOut");

  return (
    canStop && (
      <GenerationFailureNotice
        failure={shown.status === "failed" ? "connection" : "generation"}
        retry={shown.restart}
      />
    )
  );
}

/** Follows the reading without drawing it: the screen itself fills in. */
function FollowReading({
  onRead,
  onStopped,
  request,
  retry,
}: {
  onRead: () => Promise<void>;
  onStopped: () => void;
  request: BrandRequestView;
  retry: () => Promise<unknown>;
}) {
  return (
    <FollowedRun
      generationId={request.generationId}
      key={request.generationId}
      kind="understanding"
      onReady={() => void safeAsync(onRead)}
      restart={retry}
    >
      {(run) => <ReadingProgress onRead={onRead} onStopped={onStopped} run={run} />}
    </FollowedRun>
  );
}

/** The page of a request a press just sent, drawn from what it sent until the page itself arrives. */
export function RequestArriving() {
  const [requestId = ""] = usePathname().split("/").slice(-1);
  const request = findSentRequest(requestId);
  const reading = useRequestTitle(request ?? UNREAD_REQUEST);

  return (
    <StepScreen aria-busy mark={<CompanyHomeLink />} title={reading}>
      <RequestFacts request={request ?? UNREAD_REQUEST} />
      <RequestProducts request={request ?? UNREAD_REQUEST} />
    </StepScreen>
  );
}

/**
 * What a person brought to a company, from the moment it's sent: their own words while they're read,
 * then what we understood and what helps, or an honest way on when nothing here does.
 */
export function RequestClient({
  companySlug,
  example,
  initialRequest,
  zoonkUrl,
}: {
  companySlug: string;
  example: string;
  initialRequest: BrandRequestView;
  /** zoonk.com in the reader's language, which teaches what this company can't. */
  zoonkUrl: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const signUpHref = useSignUpHref();
  const startError = useStartError();
  const limitError = useGoalLimitError();
  const locale = useAppLocale();
  const [request, setRequest] = useState(initialRequest);
  const [error, setError] = useState<GoalError | null>(null);
  const [changing, setChanging] = useState(false);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();
  const title = useRequestTitle(request);

  const read = async () => {
    const latest = await readCompanyRequest(request.id);

    if (latest) {
      setRequest(latest);
    } else {
      router.refresh();
    }
  };

  const readAgain = async () => {
    setError(null);
    const outcome = await retryCompanyRequest(request.id);

    if (outcome.status === "sent") {
      setRequest(outcome.request);
      return outcome.request.generationId;
    }

    // The box shows which file is gone, with the rest of what they sent.
    if (outcome.status === "materialUnavailable") {
      setChanging(true);
    } else if (outcome.status === "gone") {
      router.refresh();
    } else if (outcome.status === "loginNeeded") {
      leave(getLoginPath({ locale, next: `/ask/${request.id}` }));
    } else {
      setError(startError(outcome));
    }

    return null;
  };

  const startPlan = () =>
    startTransition(async () => {
      setError(null);
      const { data } = await safeAsync(() => noteAppWrite(startCompanyPlan(request.id)));
      const outcome = data ?? ({ status: "failed" } as const);

      if (outcome.status === "started") {
        router.push("/today");
        return;
      }

      if (outcome.status === "gone") {
        router.refresh();
        return;
      }

      if (outcome.status === "loginNeeded") {
        leave(getLoginPath({ locale, next: `/ask/${request.id}` }));
        return;
      }

      if (outcome.status === "consentNeeded") {
        const { companySlug: slug } = outcome;
        const next = `/ask/${request.id}`;
        leave(getConsentPath({ companySlug: slug, locale, next }));
        return;
      }

      setError(
        outcome.status === "failed"
          ? { message: t("We couldn’t start your plan. Try again."), needsAccount: false }
          : limitError(outcome),
      );
    });

  const mark = <CompanyHomeLink />;

  if (changing || request.status === "unclear") {
    return (
      <StepScreen
        mark={mark}
        title={
          request.status === "unclear"
            ? title
            : t({
                description:
                  "Title over the box that puts back what a person wrote to a company, for them to change it.",
                message: "What should we change?",
              })
        }
      >
        <ProblemStart companySlug={companySlug} example={example} sent={request} />
      </StepScreen>
    );
  }

  const actions = !error?.needsAccount && request.status !== "reading" && (
    <RequestActions
      busy={asking || leaving}
      onChange={() => setChanging(true)}
      onRetry={() =>
        startTransition(async () => {
          await safeAsync(readAgain);
        })
      }
      onStart={startPlan}
      request={request}
      zoonkUrl={zoonkUrl}
    />
  );

  return (
    <StepScreen
      actions={actions}
      aria-busy={request.status === "reading"}
      mark={mark}
      note={actions && error && <GoalErrorMessage error={error} />}
      title={title}
    >
      {request.status !== "unsafe" && <RequestFacts request={request} />}
      <RequestProducts request={request} />
      {request.status === "reading" && (
        <FollowReading
          onRead={read}
          onStopped={() => setRequest({ ...request, status: "failed" })}
          request={request}
          retry={readAgain}
        />
      )}
      {!actions && <GoalErrorAlert error={error} signUpHref={signUpHref} />}
    </StepScreen>
  );
}
