"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { changeLastDayAction, takeOutAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Field, FieldDescription, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useBringBack } from "./use-bring-back";

export function TakeOut({
  company,
  onClose,
  person: { id: personId, lastDay, name },
}: {
  company: string;
  onClose: () => void;
  person: { id: string; lastDay: string | null; name: string };
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const { bringBack } = useBringBack(company);
  const today = useIsoToday();
  const [day, setDay] = useState(lastDay ?? today);
  const isAhead = day > today;
  const isLate = day !== "" && day < today;

  return (
    <ConfirmDialog
      action={isAhead ? t("Set their last day") : t("Take them out")}
      busy={pending}
      description={
        isAhead
          ? t("They go on until then, and see what goes with them.")
          : t(
              "Your courses close for them on their next tap. What they finished stays with you until you delete it. Their own Zoonk stays theirs, but they need that email or a passkey to log in to it.",
            )
      }
      onClose={onClose}
      onConfirm={() =>
        change(() => (isAhead ? changeLastDayAction : takeOutAction)(company, { day, personId }), {
          onReady: () => {
            if (isAhead) {
              onClose();
              return;
            }

            router.push(getCompanyPath(company, "/people"));

            showSuccessToast(
              t({
                description: "Somebody was just taken out of a company.",
                message: "{name} is out",
                values: { name },
              }),
              { label: t("Undo"), onClick: () => bringBack({ id: personId, name }) },
            );
          },
          refusals: {
            lastOwner: t("A company always has an owner. Make somebody else one first."),
            ownersOnly: t("Only an owner can take an owner out."),
            passed: t("That day passed."),
          },
        })
      }
      title={t("Take {name} out?", { name })}
    >
      <Field>
        <FieldLabel htmlFor={id}>{t("Their last day")}</FieldLabel>
        <Input
          aria-describedby={isLate ? `${id}-late` : undefined}
          id={id}
          onChange={(event) => setDay(event.target.value)}
          type="date"
          value={day}
        />
        {isLate && (
          <FieldDescription id={`${id}-late`}>
            {t({
              description:
                "Under somebody's last day, when it already passed. The company pays for them by the day, until today.",
              message: "They count until today",
            })}
          </FieldDescription>
        )}
      </Field>
    </ConfirmDialog>
  );
}
