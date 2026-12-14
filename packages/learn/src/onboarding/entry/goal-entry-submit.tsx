"use client";

import { useEnterClick } from "@zoonk/ui/hooks/use-keyboard";
import { useExtracted } from "next-intl";
import { EnterButton } from "../../_components/enter-button";
import { OnboardingActions } from "../onboarding-frame";
import { GoalFieldSubmit } from "./goal-field";

/** In a section the box holds its own button; on its own page the button is the page's main action. */
export function GoalEntrySubmit({
  busy,
  disabled,
  form,
  hasMaterial = false,
  pinned = Boolean(form),
}: {
  busy?: boolean;
  disabled?: boolean;
  form?: string;
  hasMaterial?: boolean;
  pinned?: boolean;
}) {
  const t = useExtracted();
  const ref = useEnterClick<HTMLButtonElement>();

  if (!pinned) {
    return (
      <GoalFieldSubmit busy={busy} disabled={disabled} ref={ref}>
        {hasMaterial ? t("Continue") : t("Build my plan")}
      </GoalFieldSubmit>
    );
  }

  return (
    <OnboardingActions>
      {/* Enter in the goal's field submits its form, so the key is the field's. */}
      <EnterButton busy={busy} disabled={disabled} enter="host" form={form} ref={ref} type="submit">
        {hasMaterial ? t("Continue") : t("Build my plan")}
      </EnterButton>
    </OnboardingActions>
  );
}
