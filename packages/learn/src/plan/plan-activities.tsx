"use client";

import {
  LANGUAGE_ACTIVITY_TYPES,
  type LanguageActivityType,
} from "@zoonk/core/language/activities/language-activities";
import { Toggle } from "@zoonk/ui/components/toggle";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { PageSectionTitle } from "../_components/page";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";

export function useActivityName() {
  const t = useExtracted();

  const names: Record<LanguageActivityType, string> = {
    listening: t("Listening"),
    speaking: t("Speaking"),
    vocabulary: t("New words"),
    writing: t("Writing"),
  };

  return (activity: LanguageActivityType) => names[activity];
}

export function PlanActivities() {
  const t = useExtracted();
  const titleId = useId();
  const activityName = useActivityName();
  const { goal, plan } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const tapped = useTappedChoice<{ activity: LanguageActivityType; isOn: boolean } | null>(null);

  if (goal.kind !== "language") {
    return null;
  }

  const skipped = new Set(plan.steering.skippedActivities);

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <PageSectionTitle id={titleId}>{t("What you practice")}</PageSectionTitle>

      <div className="flex flex-wrap gap-2">
        {LANGUAGE_ACTIVITY_TYPES.map((activity) => {
          const isOn = !skipped.has(activity);

          return (
            <Toggle
              className="h-control px-(--control-pad)"
              disabled={isPending}
              focusableWhenDisabled
              key={activity}
              onPressedChange={() =>
                change(
                  [{ activities: [activity], kind: isOn ? "skipActivities" : "restoreActivities" }],
                  tapped.pick({ activity, isOn: !isOn }),
                )
              }
              pressed={tapped.shown?.activity === activity ? tapped.shown.isOn : isOn}
              variant="outline"
            >
              <CheckIcon
                aria-hidden="true"
                className="invisible group-aria-pressed/toggle:visible"
              />
              {activityName(activity)}
            </Toggle>
          );
        })}
      </div>
    </section>
  );
}
