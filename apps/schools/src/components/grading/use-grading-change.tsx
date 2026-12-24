"use client";

import { changeGradingAction, previewGradingAction } from "@/lib/grading-actions";
import { useChange } from "@/lib/use-change";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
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
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";

export type GradingChange = Parameters<typeof previewGradingAction>[0] extends infer Sent
  ? Sent extends { change: infer Change }
    ? Change
    : never
  : never;

type Preview = Extract<
  Awaited<ReturnType<typeof previewGradingAction>>,
  { status: "ready" }
>["data"];

type Effects = Extract<Preview, { status: "ready" }>["effects"];
type Asking = { change: GradingChange; preview: Exclude<Preview, { status: "invalid" }> };

const NO_EFFECTS: Effects = { labels: 0, nowFail: 0, nowPass: 0, nowUnder: 0, underNoMore: 0 };

function useEffectWords() {
  const t = useExtracted();

  return ({ labels, nowFail, nowPass, nowUnder, underNoMore }: Effects): string[] =>
    [
      nowFail > 0 &&
        t(
          "{count, plural, one {# grade that passed won’t anymore.} other {# grades that passed won’t anymore.}}",
          { count: nowFail },
        ),
      nowPass > 0 &&
        t(
          "{count, plural, one {# grade that didn’t pass now does.} other {# grades that didn’t pass now do.}}",
          { count: nowPass },
        ),
      labels > 0 &&
        t(
          "{count, plural, one {# grade gets another letter.} other {# grades get another letter.}}",
          { count: labels },
        ),
      nowUnder > 0 &&
        t(
          "{count, plural, one {# student no longer has enough attendance.} other {# students no longer have enough attendance.}}",
          { count: nowUnder },
        ),
      underNoMore > 0 &&
        t(
          "{count, plural, one {# student has enough attendance again.} other {# students have enough attendance again.}}",
          { count: underNoMore },
        ),
    ].filter((line) => line !== false);
}

function AskFirst({
  asking: { preview },
  busy,
  onClose,
  onConfirm,
}: {
  asking: Asking;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useExtracted();
  const toWords = useEffectWords();
  const waits = preview.status === "nextYear";

  return (
    <AlertDialog onOpenChange={(open) => !open && onClose()} open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {waits ? t("Start with next year?") : t("Change grades already given?")}
          </AlertDialogTitle>
          <AlertDialogDescription render={<div className="flex flex-col gap-1" />}>
            {preview.status === "nextYear" ? (
              <p>
                {t(
                  "{count, plural, one {# grade was already given this way, so this year stays as it is.} other {# grades were already given this way, so this year stays as it is.}}",
                  { count: preview.marks },
                )}
              </p>
            ) : (
              toWords(preview.effects).map((line) => <p key={line}>{line}</p>)
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction busy={busy} enter="off" onClick={onConfirm}>
            {waits ? t("Start next year") : t("Change them")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Changes how some grades are marked. When marks or attendance already there would read another way, it says
 * how many and asks; otherwise it just saves.
 */
export function useGradingChange({
  grades,
  onDone,
  yearId,
}: {
  grades: string[];
  onDone?: () => void;
  yearId: string;
}) {
  const t = useExtracted();
  const format = useFormatNumber();
  const formatShare = useFormatShare();
  const { change: send, pending } = useChange();
  const [asking, setAsking] = useState<Asking | null>(null);

  function save({ change, preview }: Asking) {
    send(
      () =>
        changeGradingAction({
          change,
          grades,
          seen: preview.status === "ready" ? preview.effects : null,
          when: preview.status === "ready" ? "now" : "nextYear",
          yearId,
        }),
      {
        onDone: () => {
          setAsking(null);
          onDone?.();

          showSuccessToast(
            preview.status === "ready"
              ? t({
                  description: "[item-status] What someone just changed was saved.",
                  message: "Saved",
                })
              : t("Saved for next year"),
          );
        },
        why: {
          changedMeanwhile: t("Someone gave a grade meanwhile. Try again to see what changes."),
        },
      },
    );
  }

  function submit(change: GradingChange) {
    send(() => previewGradingAction({ change, grades, yearId }), {
      onDone: (preview) => {
        if (preview.status === "invalid") {
          showErrorToast(
            preview.law && preview.least !== null
              ? t("The law here asks for at least {least}.", {
                  least: preview.least <= 1 ? formatShare(preview.least) : format(preview.least),
                })
              : t(
                  "Those numbers don’t fit together. Check the lowest, the highest and the passing grade.",
                ),
          );

          return;
        }

        const hasEffects =
          preview.status === "nextYear" ||
          Object.values(preview.effects).some((count) => count > 0);

        if (hasEffects) {
          setAsking({ change, preview });
        } else {
          save({ change, preview: { effects: NO_EFFECTS, status: "ready" } });
        }
      },
    });
  }

  return {
    /** Drawn beside the sheet that asked. */
    asking: asking && (
      <AskFirst
        asking={asking}
        busy={pending}
        onClose={() => setAsking(null)}
        onConfirm={() => save(asking)}
      />
    ),
    pending,
    submit,
  };
}
