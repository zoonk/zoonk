"use client";

import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ProblemBox } from "@zoonk/learn/company/problem-box";
import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import { type StartAttachment } from "@zoonk/learn/onboarding/entry/material-goal";
import { type GoalError, useStartError } from "@zoonk/learn/onboarding/goal-errors";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { usePathname, useRouter } from "../i18n/navigation";
import { getLoginPath } from "../lib/auth/login-href";
import { GUEST_ATTACH_ACTIONS } from "../lib/goals/guest-attach-actions";
import { noteAppWrite } from "../lib/http/app-write-ledger";
import { type RequestOutcome, sendCompanyRequest } from "./company-request";
import { handOffRequest } from "./sent-request";

type Ask = { problemId?: string; sourceIds?: string[]; words?: string };

/**
 * Sends what a person brings to a company's page, then opens it: the page shows what they sent, and
 * what we understood as it comes. `onMissing` hears of files that can't be read anymore.
 */
export function useSendProblem({
  companySlug,
  onMissing,
  replacing,
}: {
  companySlug: string;
  onMissing?: (sourceIds: string[]) => void;
  replacing?: string;
}) {
  const language = useAppLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { leave } = useLeavePage();
  const startError = useStartError();
  const t = useExtracted();

  const goneText = t({
    description:
      "When someone pressed one of the things a company suggests, and the company took it away meanwhile.",
    message: "This one isn’t here anymore. Pick another, or write your own.",
  });

  const [error, setError] = useState<GoalError | null>(null);

  const show = (outcome: RequestOutcome): boolean => {
    if (outcome.status === "sent") {
      handOffRequest(outcome.request);
      router.push(`/ask/${outcome.request.id}`);
      return true;
    }

    if (outcome.status === "materialUnavailable") {
      onMissing?.(outcome.sourceIds);
    } else if (outcome.status === "gone") {
      // Read again, the page shows what it still has, or that it's not here anymore.
      router.refresh();
      setError({ message: goneText, needsAccount: false });
    } else if (outcome.status === "loginNeeded") {
      leave(getLoginPath({ locale: language, next: pathname }));
    } else {
      setError(startError(outcome));
    }

    return false;
  };

  /** Resolves to whether it was sent. */
  const send = async (ask: Ask) => {
    setError(null);

    return show(
      await noteAppWrite(
        sendCompanyRequest({
          companySlug,
          input: { ...ask, language, replacing, timeZone: getLocalTimeZone() },
        }),
      ),
    );
  };

  return { error, fail: () => setError(startError({ status: "failed" })), send };
}

/** What a request was sent with, put back in the box by what each file is: its name stayed behind. */
function useSentMaterial(sent: BrandRequestView | undefined): StartAttachment[] {
  const t = useExtracted();

  return (sent?.files ?? []).map(({ id, kind }) => ({
    id,
    kind: kind === "photo" ? "image" : "file",
    readStatus: "readable",
    title: kind === "photo" ? t("Your photo") : t("Your file"),
  }));
}

/**
 * A company's box, however a page draws it. A send that doesn't go keeps the words and the files.
 * `sent` puts back an earlier request, to change it.
 */
export function useProblemBox({
  companySlug,
  sent,
}: {
  companySlug: string;
  sent?: BrandRequestView;
}) {
  const language = useAppLocale();
  const defaultAttached = useSentMaterial(sent);

  const problem = useSendProblem({
    companySlug,
    onMissing: (sourceIds) => box.markMissing(sourceIds),
    replacing: sent?.id,
  });

  const box = useToolBox({
    attach: GUEST_ATTACH_ACTIONS,
    defaultAttached,
    defaultValue: sent?.words,
    language,
    onFailed: problem.fail,
    onSend: async ({ sourceIds, words }) => {
      await problem.send({ sourceIds, words: words || undefined });
    },
  });

  return { box, error: problem.error };
}

/** The company's box, wired to its site. */
export function ProblemStart({
  companySlug,
  example,
  sent,
}: {
  companySlug: string;
  example: string;
  sent?: BrandRequestView;
}) {
  const signUpHref = useSignUpHref();
  const { box, error } = useProblemBox({ companySlug, sent });

  return (
    <div className="flex flex-col gap-4">
      <ProblemBox box={box} example={example} />
      <GoalErrorAlert error={error} signUpHref={signUpHref} />
    </div>
  );
}
