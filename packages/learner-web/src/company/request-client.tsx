"use client";

import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { RequestFacts, RequestProducts } from "@zoonk/learn/company/request-facts";
import { StepScreen } from "@zoonk/learn/company/step-screen";
import { FollowedRun } from "@zoonk/learn/generation/generation-follower";
import { GenerationFailureNotice } from "@zoonk/learn/generation/generation-wait";
import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import { type GoalError, useStartError } from "@zoonk/learn/onboarding/goal-errors";
import { Button } from "@zoonk/ui/components/button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { useRouter } from "../i18n/navigation";
import { getGoalStartHref } from "../lib/goals/goal-start-hrefs";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { CompanyHomeLink } from "./company-home-link";
import { readCompanyRequest, retryCompanyRequest, startCompanyPlan } from "./company-request";
import { ProblemStart } from "./problem-start";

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

/** Follows the reading without drawing it: the screen itself fills in. Only a stopped one shows here. */
function FollowReading({
  onRead,
  request,
  retry,
}: {
  onRead: () => void;
  request: BrandRequestView;
  retry: () => Promise<unknown>;
}) {
  return (
    <FollowedRun
      generationId={request.generationId}
      key={request.generationId}
      kind="understanding"
      onInterrupted={onRead}
      onReady={onRead}
      restart={retry}
    >
      {({ failure, retry: again }) =>
        failure && <GenerationFailureNotice failure={failure} retry={again} />
      }
    </FollowedRun>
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
  const [request, setRequest] = useState(initialRequest);
  const [error, setError] = useState<GoalError | null>(null);
  const [changing, setChanging] = useState(false);
  const [busy, startTransition] = useTransition();
  const title = useRequestTitle(request);

  const read = () =>
    startTransition(async () => {
      const { data: latest } = await safeAsync(() => readCompanyRequest(request.id));

      if (latest) {
        setRequest(latest);
      }
    });

  const readAgain = async () => {
    setError(null);
    const outcome = await retryCompanyRequest(request.id);

    if (outcome.status === "sent") {
      setRequest(outcome.request);
      return outcome.request.generationId;
    }

    if (outcome.status !== "materialUnavailable") {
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

      setError(startError(outcome));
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

  const change = (label: string) => (
    <Button
      className="grow lg:grow-0"
      onClick={() => setChanging(true)}
      size="lg"
      variant="outline"
    >
      {label}
    </Button>
  );

  const actions = {
    beyond: (
      <>
        {change(t("Change it"))}
        <EnterLink
          className="grow lg:grow-0"
          href={`${zoonkUrl}${getGoalStartHref(request.words || (request.need ?? ""))}`}
          link={DocumentLink}
          size="lg"
        >
          {t("Learn it on Zoonk")}
        </EnterLink>
      </>
    ),
    failed: (
      <>
        {change(t("Change it"))}
        <EnterButton
          busy={busy}
          className="grow lg:grow-0"
          onClick={() =>
            startTransition(async () => {
              await safeAsync(readAgain);
            })
          }
          size="lg"
        >
          {t("Try again")}
        </EnterButton>
      </>
    ),
    helps: error?.needsAccount ? null : (
      <>
        {change(
          t({
            description:
              "The button beside “Build my plan”, for a person to correct what we understood of what they want.",
            message: "Fix something",
          }),
        )}
        <EnterButton busy={busy} className="grow lg:grow-0" onClick={startPlan} size="lg">
          {t("Build my plan")}
        </EnterButton>
      </>
    ),
    reading: null,
    unsafe: change(t("Change it")),
  }[request.status];

  return (
    <StepScreen
      actions={actions}
      aria-busy={request.status === "reading"}
      mark={mark}
      title={title}
    >
      {request.status !== "unsafe" && <RequestFacts request={request} />}
      <RequestProducts request={request} />
      {request.status === "reading" && (
        <FollowReading onRead={read} request={request} retry={readAgain} />
      )}
      <GoalErrorAlert error={error} signUpHref={signUpHref} />
    </StepScreen>
  );
}
