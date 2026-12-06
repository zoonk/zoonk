"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { ChoiceList } from "../onboarding/choice-list";
import { type PlanAudience, usePlanScreen } from "./plan-context";

type Audience = PlanAudience["built"];

export function useAudienceLabels(): Record<Audience, string> {
  const t = useExtracted();

  return {
    general: t({
      description:
        "A choice about the learner's background: they don't work in the field of the subject they're learning.",
      message: "I'm new to this field",
    }),
    practitioner: t({
      description:
        "A choice about the learner's background: they work in the field of the subject they're learning, such as a doctor learning about a disease.",
      message: "I work in this field",
    }),
  };
}

function ChangeAudienceDialog({
  asking,
  onCancel,
  onConfirm,
  saving,
}: {
  asking: { audience: Audience; open: boolean } | null;
  onCancel: () => void;
  onConfirm: () => void;
  saving: boolean;
}) {
  const t = useExtracted();

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next && !saving) {
          onCancel();
        }
      }}
      open={asking?.open ?? false}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t({
              description:
                "Title of the question before a goal's lessons are written for another reader",
              message: "Change your background?",
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {asking?.audience === "practitioner"
              ? t({
                  description:
                    "Under the question before switching to lessons for someone in the field",
                  message:
                    "We'll write your next lessons for someone who works in this field. Finished lessons stay done.",
                })
              : t({
                  description: "Under the question before switching to lessons for a newcomer",
                  message:
                    "We'll write your next lessons for someone new to this field. Finished lessons stay done.",
                })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>{t("Cancel")}</AlertDialogCancel>
          <form action={onConfirm} className="contents">
            <AlertDialogAction busy={saving} type="submit">
              {t({
                description: "Confirms a new background for the goal",
                message: "Change background",
              })}
            </AlertDialogAction>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Whom the lessons are written for, as the learner says it about themselves. A new answer rebuilds
 * the plan, so it asks first; the old answer stays picked until the new one saves.
 */
export function PlanAudienceChoice() {
  const t = useExtracted();
  const labelId = useId();
  const labels = useAudienceLabels();
  const audience = usePlanScreen().goal.audience;
  // The pick stays after the question closes, so its words hold still while it leaves.
  const [asking, setAsking] = useState<{ audience: Audience; open: boolean } | null>(null);
  const [saving, startSaving] = useTransition();
  const saveFailed = useChangeSaveFailed();

  if (!audience) {
    return null;
  }

  const shown = audience.switching ?? audience.built;

  const confirm = () => {
    if (!asking) {
      return;
    }

    const picked = asking.audience;

    startSaving(async () => {
      const { data: saved } = await safeAsync(() => audience.onChange(picked));

      startSaving(() => {
        setAsking({ audience: picked, open: false });

        if (!saved) {
          saveFailed();
        }
      });
    });
  };

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium" id={labelId}>
        {t({
          description:
            "Title of a choice between working in the field of the goal's subject or being new to it",
          message: "Your background",
        })}
      </h3>

      <ChoiceList
        choices={[
          {
            description: t({
              description: "Under the choice of working in the goal's field",
              message: "Lessons use the field's terms and cases",
            }),
            label: labels.practitioner,
            value: "practitioner",
          },
          {
            description: t({
              description: "Under the choice of being new to the goal's field",
              message: "Lessons explain the field's terms as they come up",
            }),
            label: labels.general,
            value: "general",
          },
        ]}
        label={t({
          description:
            "Title of a choice between working in the field of the goal's subject or being new to it",
          message: "Your background",
        })}
        numberKeys={false}
        onChange={(picked) => {
          if (picked !== shown) {
            setAsking({ audience: picked, open: true });
          }
        }}
        readOnly={saving}
        value={shown}
      />

      <ChangeAudienceDialog
        asking={asking}
        onCancel={() => setAsking((current) => current && { ...current, open: false })}
        onConfirm={confirm}
        saving={saving}
      />
    </section>
  );
}
