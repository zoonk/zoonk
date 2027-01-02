"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { undoListAction } from "@/lib/actions/company-actions";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";

const LOOK_AGAIN_MS = 3000;

/** It goes on whoever closes the page. */
export function MovingList({
  list: { added, done, state, total },
}: {
  list: { added: number; done: number; state: "adding" | "undoing"; total: number };
}) {
  const t = useExtracted();
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [router]);

  const isAdding = state === "adding";

  return (
    <div className="flex flex-col gap-2" role="status">
      <span className="text-sm font-medium">
        {isAdding
          ? t(
              "{done, plural, one {# of {total, number} is in} other {# of {total, number} are in}}",
              { done, total },
            )
          : t("Undoing your list, {count, number} to go", { count: added })}
      </span>
      {isAdding && (
        <Meter className="max-w-sm">
          <MeterFill className="bg-success" share={total > 0 ? done / total : 1} />
        </Meter>
      )}
    </div>
  );
}

export type AddedList = { added: number; appliedAt: Date; id: string; undoUntil: Date };

export function useUndoList({ company, list }: { company: string; list: AddedList | null }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { change, pending } = useChange();
  const [asking, setAsking] = useState(false);

  return {
    dialog: list && asking && (
      <ConfirmDialog
        action={t("Take them out")}
        busy={pending}
        description={[
          t("{count, plural, one {# person came} other {# people came}} from a list on {day}.", {
            count: list.added,
            day: formatDate(list.appliedAt, "sentence"),
          }),
          t(
            "Everyone it added leaves, and everyone it changed goes back to how they were. You can do this until {day}.",
            { day: formatDate(list.undoUntil, "sentence") },
          ),
        ].join(" ")}
        onClose={() => setAsking(false)}
        onConfirm={() =>
          change(() => undoListAction(company, list.id), {
            onReady: () => {
              setAsking(false);
              showSuccessToast(t("Undone"));
            },
            refusals: {
              lastOwner: t("The only owner is on that list. Make somebody else an owner first."),
              ownersOnly: t("An owner is on that list, so only an owner can undo it."),
              tooLate: t("Somebody undid it already, or its 30 days passed."),
            },
          })
        }
        title={t("Undo this list?")}
      />
    ),
    label:
      list &&
      t({
        description: "Menu item: takes back a list of people somebody added. {day} is that day.",
        message: "Undo the list of {day}",
        values: { day: formatDate(list.appliedAt) },
      }),
    pending,
    press: () => setAsking(true),
  };
}
