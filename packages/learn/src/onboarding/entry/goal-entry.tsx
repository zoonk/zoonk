"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { PageSectionTitle } from "../../_components/page";
import { FreeStartNote } from "../free-start-note";
import { type GoalError } from "../goal-errors";
import {
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingTitle,
} from "../onboarding-frame";
import { useOnboardingHost } from "../onboarding-host";
import { GoalBox, type GoalPasteHandler } from "./goal-box";
import { GoalEntrySubmit } from "./goal-entry-submit";
import { GoalExamples } from "./goal-examples";
import { type useGoalFieldAction } from "./goal-field";
import { GoalErrorAlert } from "./goal-outcomes";

/** The box's material: chips in it, the paperclip among its controls, and what to say under it. */
export type GoalEntryMaterial = {
  /** Its sign-up prompt shows, so the note that no account is needed would contradict it. */
  asksAccount: boolean;
  chips: React.ReactNode;
  notices: React.ReactNode;
  onDropFiles: (files: File[]) => void;
  onPaste: GoalPasteHandler;
  onUndo: () => boolean;
  paperclip: React.ReactNode;
};

export function GoalEntry({
  defaultGoal,
  error,
  fromSharedPlan = false,
  goal,
  hasAccount,
  material,
  onPick,
  sending = false,
  signUpHref,
}: {
  defaultGoal: string;
  error: GoalError | null;
  fromSharedPlan?: boolean;
  goal: ReturnType<typeof useGoalFieldAction>;
  hasAccount: boolean;
  material?: GoalEntryMaterial;
  /** An example picked: written in the box and sent. */
  onPick: (example: string) => void;
  /** Sent, and waiting for material still being added before it goes. */
  sending?: boolean;
  signUpHref: string;
}) {
  const t = useExtracted();
  const host = useOnboardingHost();
  const section = host?.kind === "section";
  const formId = useId();
  const { chips, notices, onDropFiles, onPaste, onUndo, paperclip, asksAccount } = material ?? {};
  const hasMaterial = Boolean(chips);

  return (
    <OnboardingColumn
      bar={!section && <GoalEntrySubmit busy={sending} hasMaterial={hasMaterial} form={formId} />}
      className={cn(section && "gap-4")}
    >
      {section ? (
        <PageSectionTitle className={host.titleClassName}>{t("Start a goal")}</PageSectionTitle>
      ) : (
        <OnboardingHeading>
          <OnboardingTitle>{t("What's your goal?")}</OnboardingTitle>
          {fromSharedPlan && (
            <OnboardingDescription>
              {t("Your plan starts from the plan someone shared with you.")}
            </OnboardingDescription>
          )}
        </OnboardingHeading>
      )}

      <div className="flex flex-col gap-3">
        <GoalBox
          classNames={{ label: hasMaterial ? "sr-only" : undefined }}
          defaultValue={defaultGoal}
          goal={goal}
          id={formId}
          material={chips}
          onDropFiles={onDropFiles}
          onPaste={onPaste}
          onUndo={onUndo}
          readOnly={sending}
        >
          {paperclip}
          {section && <GoalEntrySubmit busy={sending} hasMaterial={hasMaterial} />}
        </GoalBox>

        {notices}
      </div>

      {section && !hasAccount && !asksAccount && <FreeStartNote className="min-[72rem]:hidden" />}

      <GoalErrorAlert error={error} signUpHref={signUpHref} />

      {!hasMaterial && (
        <GoalExamples
          className={cn(section && "min-[72rem]:hidden")}
          disabled={sending}
          onPick={onPick}
        />
      )}
    </OnboardingColumn>
  );
}
