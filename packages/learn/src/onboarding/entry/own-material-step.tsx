"use client";

import { FileButton } from "@zoonk/ui/components/file-button";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useId, useRef } from "react";
import { SignUpMainLink } from "../../_components/subscribe-gate";
import { TASK_MAIN_ACTION_CLASS } from "../../_components/task-action-class";
import { useAppLocale } from "../../_utils/locale";
import { MaterialBox, useMaterialDraft } from "../../research/request-material-box";
import { type AttachedSource, type GoalAttachActions } from "../onboarding-actions";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../onboarding-frame";
import { carryMaterial, takeCarriedMaterial } from "./carried-material";
import { toHeldText } from "./material-items";
import { Paperclip } from "./paperclip";
import { ACCEPTED_FILES } from "./use-attach-material";

type MaterialDraft = ReturnType<typeof useMaterialDraft>;

/** The picker itself while there's nothing to send; a guest's opens once they have an account. */
function MainAction({
  canAttach,
  draft: { canSend, material, sending },
  formId,
  onSignUp,
  signUpHref,
}: {
  canAttach: boolean;
  draft: MaterialDraft;
  formId: string;
  onSignUp: () => void;
  signUpHref: string;
}) {
  const t = useExtracted();
  const pick = t("Add a file or a photo");

  if (material.asksAccount) {
    return <SignUpMainLink href={signUpHref} onClick={onSignUp} />;
  }

  if (canSend || material.capped) {
    return (
      <OnboardingPrimaryButton busy={sending} disabled={!canSend} form={formId} type="submit">
        {t("Continue")}
      </OnboardingPrimaryButton>
    );
  }

  if (!canAttach) {
    return <OnboardingPrimaryButton onClick={material.askAccount}>{pick}</OnboardingPrimaryButton>;
  }

  return (
    <FileButton
      accept={ACCEPTED_FILES}
      className={TASK_MAIN_ACTION_CLASS}
      multiple
      onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = "";
        material.addFiles(files);
      }}
      size="xl"
      variant="default"
    >
      {pick}
    </FileButton>
  );
}

/**
 * The learner's words name material they have and nothing came with them: they add it before
 * anything is planned, or go on without it.
 */
export function OwnMaterialStep({
  attach,
  canAttach,
  onAdd,
  onSkip,
  signUpHref,
}: {
  attach: GoalAttachActions;
  canAttach: boolean;
  onAdd: (sources: AttachedSource[]) => void;
  onSkip: () => void;
  signUpHref: string;
}) {
  const t = useExtracted();
  const formId = useId();
  const draft = useMaterialDraft({ attach, canAttach, language: useAppLocale(), retained: [] });
  const { items, material, send, sending, setItems, words } = draft;

  const left = useRef(false);

  const takeCarried = useEffectEvent(() => {
    const carried = takeCarriedMaterial();

    if (carried) {
      setItems(carried.items);
    }
  });

  useEffect(() => {
    left.current = false;
    takeCarried();

    return () => {
      left.current = true;
    };
  }, []);

  /** Someone who went back while their file was on its way sends nothing. */
  const add = (sources: AttachedSource[]) => {
    if (!left.current) {
      onAdd(sources);
    }
  };

  /** What they wrote or pasted here comes back with them, on this same step. */
  const carry = () =>
    carryMaterial({
      items: words.trim() ? [...items, toHeldText(words.trim())] : items,
      words: "",
    });

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions
          note={
            material.asksAccount && (
              <p className="text-muted-foreground text-sm" role="status">
                {t("Create an account to add your own material.")}
              </p>
            )
          }
        >
          <OnboardingSecondaryButton disabled={sending} onClick={onSkip}>
            {t("Not now")}
          </OnboardingSecondaryButton>
          <MainAction
            canAttach={canAttach}
            draft={draft}
            formId={formId}
            onSignUp={carry}
            signUpHref={signUpHref}
          />
        </OnboardingActions>
      }
    >
      <OnboardingHeading>
        <OnboardingTitle>{t("Add your notes, slides or book")}</OnboardingTitle>
        <OnboardingDescription>
          {t("Your plan and lessons will follow them.")}
        </OnboardingDescription>
      </OnboardingHeading>

      <MaterialBox
        draft={draft}
        formId={formId}
        onSubmit={() => {
          if (canAttach) {
            void send({ busy: false, onReady: add });
          } else {
            material.askAccount();
          }
        }}
      >
        {items.length > 0 && !material.capped && (
          <Paperclip
            canAttach={canAttach}
            edge="start"
            full={material.left <= 0}
            onAsk={material.askAccount}
            onFiles={material.addFiles}
          />
        )}
      </MaterialBox>
    </OnboardingColumn>
  );
}
