"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { undoListAction } from "@/lib/actions/company-actions";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";

const LOOK_AGAIN_MS = 3000;

/** How far a long list got, looked at again until it's done. It goes on whoever closes the page. */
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
          ? t("{done} of {total} are in", { done: String(done), total: String(total) })
          : t("Undoing your list, {count} to go", { count: String(added) })}
      </span>
      {isAdding && (
        <Meter className="max-w-sm">
          <MeterFill className="bg-success" share={total > 0 ? done / total : 1} />
        </Meter>
      )}
    </div>
  );
}

/** The last list somebody added, for the 30 days it can be taken back. */
export function UndoList({
  company,
  list: { added, appliedAt, id, undoUntil },
}: {
  company: string;
  list: { added: number; appliedAt: Date; id: string; undoUntil: Date };
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { change, pending } = useChange();
  const [asking, setAsking] = useState(false);

  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 text-sm">
      <span>
        {t("{count, plural, one {# person came} other {# people came}} from a list on {day}.", {
          count: added,
          day: formatDate(appliedAt, "sentence"),
        })}
      </span>
      <Button busy={pending} onClick={() => setAsking(true)} variant="link">
        {t("Undo")}
      </Button>
      {asking && (
        <ConfirmDialog
          action={t("Take them out")}
          busy={pending}
          description={t(
            "Everyone it added leaves, and everyone it changed goes back to how they were. You can do this until {day}.",
            { day: formatDate(undoUntil, "sentence") },
          )}
          onClose={() => setAsking(false)}
          onConfirm={() =>
            change(() => undoListAction(company, id), {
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
      )}
    </div>
  );
}
