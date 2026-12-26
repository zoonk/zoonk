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
import { useNames } from "./list-notes";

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

export function UndoList({
  company,
  list: { added, appliedAt, id, stays, undoUntil },
}: {
  company: string;
  list: { added: number; appliedAt: Date; id: string; stays: readonly string[]; undoUntil: Date };
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { change, pending } = useChange();
  const [asking, setAsking] = useState(false);
  const toNames = useNames();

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
              onReady: ({ stays: same }) => {
                setAsking(false);

                showSuccessToast(
                  same.length > 0
                    ? t({
                        description:
                          "A list of people was just undone. {people} is one name or more, whoever it left as they were.",
                        message: "Undone. Nothing changed for {people}.",
                        values: { people: toNames(same) },
                      })
                    : t("Undone"),
                );
              },
              refusals: {
                lastOwner: t("The only owner is on that list. Make somebody else an owner first."),
                ownersOnly: t("An owner is on that list, so only an owner can undo it."),
                tooLate: t("Somebody undid it already, or its 30 days passed."),
              },
            })
          }
          title={t("Undo this list?")}
        >
          {stays.length > 0 && (
            <p className="text-sm">
              {t({
                description:
                  "Before undoing a list of people. {people} is one name or more, whoever stays as they are since their two entries became one. You can still put them in another team by hand.",
                message: "Nothing changes for {people}. You can move them by hand.",
                values: { people: toNames(stays) },
              })}
            </p>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
