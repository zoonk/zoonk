"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { useCoveredBy } from "../../_components/allowance-context";
import { PageSection, PageSectionTitle } from "../../_components/page";
import { TryLessonRow } from "../../ready-lessons/ready-lessons-sheet";
import { FreeStartNote } from "../free-start-note";
import { type GoalError } from "../goal-errors";
import {
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingTitle,
} from "../onboarding-frame";
import { useOnboardingHost } from "../onboarding-host";
import { PaidByNote } from "../paid-by-note";
import { GoalBox, type GoalPasteHandler } from "./goal-box";
import { GoalEntrySubmit } from "./goal-entry-submit";
import { GoalErrorAlert } from "./goal-error";
import { GoalExamples } from "./goal-examples";
import { type useGoalFieldAction } from "./goal-field";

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
  material,
  sending = false,
  signUpHref,
}: {
  defaultGoal: string;
  error: GoalError | null;
  fromSharedPlan?: boolean;
  goal: ReturnType<typeof useGoalFieldAction>;
  material?: GoalEntryMaterial;
  /** Sent, and waiting for material still being added before it goes. */
  sending?: boolean;
  signUpHref: string;
}) {
  const t = useExtracted();
  const coveredBy = useCoveredBy();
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
      {!section && (
        <OnboardingHeading>
          <OnboardingTitle>{t("What do you want to learn?")}</OnboardingTitle>
          {fromSharedPlan && (
            <OnboardingDescription>
              {t("Your plan starts from the plan someone shared with you.")}
            </OnboardingDescription>
          )}
        </OnboardingHeading>
      )}

      <PageSection>
        {section && host.keepsTitle && <PageSectionTitle>{t("Start a goal")}</PageSectionTitle>}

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
        <PaidByNote company={coveredBy} />
      </PageSection>

      {section && host.isVisitor && !asksAccount && (
        <FreeStartNote className="min-[72rem]:hidden" />
      )}

      <GoalErrorAlert error={error} signUpHref={signUpHref} />

      {!hasMaterial && <TryLessonRow />}

      {!hasMaterial && !section && (
        <GoalExamples
          disabled={sending}
          onPick={(words) => {
            goal.replace(words);
            goal.send(words);
          }}
        />
      )}
    </OnboardingColumn>
  );
}
