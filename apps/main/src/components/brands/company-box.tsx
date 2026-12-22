"use client";

import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import {
  GoalField,
  GoalFieldExample,
  GoalFieldLabel,
  GoalFieldSubmit,
  GoalFieldText,
} from "@zoonk/learn/onboarding/entry/goal-field";
import { useSendProblem } from "@zoonk/learner-web/company/problem-start";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { useExtracted } from "next-intl";
import { useRef, useTransition } from "react";

const FIELD_ID = "company-problem";
const EXAMPLE_ID = "company-problem-example";
const NOTE_ID = "company-problem-note";
const MAX_WORDS = 2000;

/** A company's question answered on its public page: what's sent opens as what we understood. */
export function CompanyBox({
  children,
  companySlug,
  example,
}: {
  /** The line under the box. */
  children: React.ReactNode;
  companySlug: string;
  example: string;
}) {
  const t = useExtracted("publicGoal");
  const field = useRef<HTMLTextAreaElement>(null);
  const signUpHref = useSignUpHref();
  const problem = useSendProblem({ companySlug });
  const [sending, startSending] = useTransition();

  return (
    <div className="st-start">
      <div className="st-bar">
        <GoalField
          action={(data) => {
            const words = parseFormField(data, "words")?.trim();

            if (!words) {
              field.current?.focus();
              return;
            }

            startSending(async () => {
              const { error } = await safeAsync(() => problem.send({ words }));

              if (error) {
                problem.fail();
              }
            });
          }}
          aria-busy={sending}
          className="st-bar-form"
          noValidate
        >
          <div className="st-bar-say">
            <GoalFieldLabel className="st-bar-label" htmlFor={FIELD_ID}>
              {t("I want to")}
            </GoalFieldLabel>
            <div className="st-bar-words group/goal">
              <GoalFieldExample id={EXAMPLE_ID}>{example}</GoalFieldExample>
              <GoalFieldText
                aria-describedby={`${EXAMPLE_ID} ${NOTE_ID}`}
                className="col-start-1 row-start-1 contain-inline-size"
                id={FIELD_ID}
                maxLength={MAX_WORDS}
                name="words"
                placeholder=" "
                readOnly={sending}
                ref={field}
              />
            </div>
          </div>
          <GoalFieldSubmit busy={sending} className="st-bar-go">
            {t("Build my plan")}
          </GoalFieldSubmit>
        </GoalField>
      </div>
      <p className="st-note" id={NOTE_ID}>
        {children}
      </p>
      {/* It reads the clock, which a page written ahead of time can't, so it waits for a failure. */}
      {problem.error && <GoalErrorAlert error={problem.error} signUpHref={signUpHref} />}
    </div>
  );
}
