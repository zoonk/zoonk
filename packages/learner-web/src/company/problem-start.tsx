"use client";

import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";
import { ProblemBox } from "@zoonk/learn/company/problem-box";
import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { useProblemBox } from "./use-problem-box";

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
