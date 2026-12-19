"use client";

import {
  type OnboardingDraftView,
  type UnderstoodGoalView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type OnboardingDraftEdit } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { CreateAccountLink } from "../../_components/create-account-link";
import { EnterButton } from "../../_components/enter-button";
import { GateWords, SubscribeGate } from "../../_components/subscribe-gate";
import { GoalActions, GoalErrorMessage } from "../entry/goal-error";
import { GoalLimitBar } from "../entry/goal-limit-notice";
import { type GoalError } from "../goal-errors";
import { type GoalLimit } from "../onboarding-actions";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { type UnderstandingDraft } from "./understanding-draft";
import { readEditValue, toDraftEdit } from "./understood-edits";
import { useCardLimit } from "./understood-limit";
import { useMaterialRow } from "./understood-material-row";
import { ROW_EDIT_FORM_ID, UnderstoodFactItem, UnderstoodRowItem } from "./understood-row";
import { UnderstoodWords } from "./understood-words";
import { type EditableField, type UnderstoodRow, useUnderstoodRows } from "./use-understood-rows";

type Field = EditableField["key"];

/** By field, not row: the official dates' row turns into a deadline row once it's saved. */
type FieldEdit = { field: Field; goal: number };

function isField(row: UnderstoodRow, field: Field | null): boolean {
  return field !== null && row.editable?.key === field;
}

function useGoalRows({
  callsRequirePlus,
  countryAsked,
  goal,
  timeZone,
}: {
  callsRequirePlus: boolean;
  countryAsked?: boolean;
  goal: UnderstoodGoalView;
  timeZone: string;
}) {
  return useUnderstoodRows(timeZone)({
    breadth: goal.breadth,
    contentCountry: goal.contentCountry,
    countryAsked,
    cutoff: goal.cutoff,
    draft: goal.draft,
    examDates: goal.examDates,
    focus: goal.languageFocus ? { callsRequirePlus, value: goal.languageFocus } : null,
    languageAim: goal.languageAim,
    regionChoices: goal.regionChoices,
    scriptChoices: goal.scriptChoices,
    suggested: goal.suggested,
  });
}

function GoalCard({
  callsRequirePlus,
  edited,
  editing,
  children,
  goal,
  onEdit,
  onSave,
  startSaving,
  timeZone,
}: {
  callsRequirePlus: boolean;
  edited: Field | null;
  editing: Field | null;
  children?: React.ReactNode;
  goal: UnderstoodGoalView;
  onEdit: (field: Field | null) => void;
  onSave: (input: { field: EditableField; value: string }) => Promise<boolean>;
  startSaving: React.TransitionStartFunction;
  timeZone: string;
}) {
  const countryAsked = useFirstValue(Boolean(goal.draft.targetRegion));

  const goalRows = useGoalRows({ callsRequirePlus, countryAsked, goal, timeZone });

  return (
    <ul className="flex flex-col [&>li+li]:border-t">
      {goalRows.map((row) => (
        <UnderstoodRowItem
          editValue={readEditValue({ draft: goal.draft, row })}
          editing={isField(row, editing)}
          focusEdit={isField(row, edited)}
          key={row.id}
          onEdit={(isEditing) => onEdit(isEditing ? (row.editable?.key ?? null) : null)}
          onSave={async (value) => (row.editable ? onSave({ field: row.editable, value }) : false)}
          row={row}
          startSaving={startSaving}
          timeZone={timeZone}
        />
      ))}
      {children}
    </ul>
  );
}

function LockedGoalCard({
  callsRequirePlus,
  goal,
  timeZone,
}: {
  callsRequirePlus: boolean;
  goal: UnderstoodGoalView;
  timeZone: string;
}) {
  const rows = useGoalRows({ callsRequirePlus, goal, timeZone });

  return (
    <ul className="flex flex-col [&>li+li]:border-t">
      {rows.map((row) => (
        <UnderstoodFactItem key={row.id} row={row} />
      ))}
    </ul>
  );
}

/** A guest's next step is a free account, which studies more goals at once; an account's is subscribing. */
function LockedGoalsNote({
  count,
  hasAccount,
  offersRemedy,
}: {
  count: number;
  hasAccount: boolean;
  offersRemedy: boolean;
}) {
  const t = useExtracted();

  if (hasAccount) {
    const title = t("More goals at once need a subscription");

    const line = t(
      "{count, plural, one {Pause another goal to start this one.} other {Pause another goal to start these.}}",
      { count },
    );

    return offersRemedy ? (
      <SubscribeGate title={title}>{line}</SubscribeGate>
    ) : (
      <GateWords line={line} title={title} />
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <GateWords title={t("More goals at once come with a free account")} />
      {offersRemedy && <CreateAccountLink />}
    </div>
  );
}

/** While a row is edited, the bar saves or cancels it; Enter in the field saves too. */
function RowEditBar({ isSaving, onCancel }: { isSaving: boolean; onCancel: () => void }) {
  const t = useExtracted();

  return (
    <OnboardingActions>
      <OnboardingSecondaryButton disabled={isSaving} onClick={onCancel}>
        {t("Cancel")}
      </OnboardingSecondaryButton>
      <EnterButton busy={isSaving} enter="host" form={ROW_EDIT_FORM_ID} type="submit">
        {t("Save")}
      </EnterButton>
    </OnboardingActions>
  );
}

export function UnderstoodScreen({
  draft,
  editError,
  error,
  goal,
  goalLimit = null,
  hasAccount,
  isCreating,
  material,
  materialEditor,
  onConfirm,
  onDone,
  onRevise,
  onRewrite,
  signUpHref,
}: {
  draft: UnderstandingDraft;
  editError?: GoalError | null;
  error: GoalError | null;
  goal: string;
  goalLimit?: GoalLimit | null;
  hasAccount: boolean;
  isCreating: boolean;
  material: Pick<OnboardingDraftView, "materialMissing" | "sources">;
  materialEditor?: React.ReactNode;
  onConfirm: () => void;
  /** Set when the learner opened the card to change it: closes it, where the goal is started from. */
  onDone?: () => void;
  onRevise: (edit: OnboardingDraftEdit) => Promise<boolean>;
  onRewrite: (words: string) => void;
  signUpHref: string;
}) {
  const t = useExtracted();
  const sources = useMaterialRow()(material);
  const [editing, setEditing] = useState<FieldEdit | null>(null);
  const [edited, setEdited] = useState<FieldEdit | null>(null);
  const [rewriting, setRewriting] = useState(Boolean(onDone) && !sources?.warning);
  const [isSaving, startSaving] = useTransition();
  const fixButtonRef = useRef<HTMLButtonElement>(null);
  const { cardError, plusLimit } = useCardLimit({ draft, error, goalLimit, hasAccount });

  const edit = (next: FieldEdit | null) => {
    setEdited(next ? null : editing);
    setEditing(next);
  };

  const actions = editing ? (
    <RowEditBar isSaving={isSaving} onCancel={() => edit(null)} />
  ) : (
    <GoalActions error={cardError} signUpHref={signUpHref}>
      {!(onDone && rewriting) && (
        <OnboardingSecondaryButton
          disabled={isCreating || rewriting}
          onClick={() => setRewriting(true)}
          ref={fixButtonRef}
        >
          {t("Fix something")}
        </OnboardingSecondaryButton>
      )}
      {onDone ? (
        <OnboardingPrimaryButton onClick={onDone}>
          {t({
            description:
              "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
            message: "Done",
          })}
        </OnboardingPrimaryButton>
      ) : (
        <OnboardingPrimaryButton busy={isCreating} disabled={rewriting} onClick={onConfirm}>
          {t("Looks right")}
        </OnboardingPrimaryButton>
      )}
    </GoalActions>
  );

  return (
    <OnboardingColumn bar={plusLimit ? <GoalLimitBar limit={plusLimit} words /> : actions}>
      <UnderstoodWords
        disabled={isCreating}
        onCancel={() => {
          setRewriting(false);
          // Back on "Fix something" once it's enabled again, so keyboard users keep their place.
          requestAnimationFrame(() => fixButtonRef.current?.focus());
        }}
        onRewrite={onRewrite}
        rewriting={rewriting}
        submitVariant={onDone ? "outline" : "default"}
        words={goal}
      />

      <OnboardingHeading>
        <OnboardingTitle>{t("Here’s what we understood")}</OnboardingTitle>
      </OnboardingHeading>

      {draft.goals.map((understood, index) => (
        <GoalCard
          callsRequirePlus={draft.callsRequirePlus}
          edited={edited?.goal === index ? edited.field : null}
          editing={editing?.goal === index ? editing.field : null}
          goal={understood}
          // oxlint-disable-next-line react/no-array-index-key -- A goal's place is its identity on the card; its title can change.
          key={index}
          onEdit={(field) => edit(field ? { field, goal: index } : null)}
          onSave={({ field, value }) => onRevise(toDraftEdit({ field, goal: index, value }))}
          startSaving={startSaving}
          timeZone={draft.timeZone}
        >
          {index === 0 && sources && (
            <UnderstoodFactItem row={sources}>
              {sources.warning && !editing && !rewriting && materialEditor}
            </UnderstoodFactItem>
          )}
        </GoalCard>
      ))}

      {draft.lockedGoals.length > 0 && (
        <div className="flex flex-col gap-3">
          {draft.lockedGoals.map((understood, index) => (
            <LockedGoalCard
              callsRequirePlus={draft.callsRequirePlus}
              goal={understood}
              // oxlint-disable-next-line react/no-array-index-key -- Locked goals can't be edited; their place is their identity.
              key={index}
              timeZone={draft.timeZone}
            />
          ))}

          {draft.goals.length > 0 && (
            <LockedGoalsNote
              count={draft.lockedGoals.length}
              hasAccount={hasAccount}
              offersRemedy={!plusLimit && !error?.needsAccount}
            />
          )}
        </div>
      )}

      {!plusLimit && <GoalErrorMessage error={editError ?? cardError} />}
    </OnboardingColumn>
  );
}
