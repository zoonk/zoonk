"use client";

import { remindReaderAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type SeenFamiliesWaiting } from "@zoonk/core/schools/today/see-families-waiting";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Emails whoever has to answer a family that it waits, once a day. */
export function RemindButton({
  remind: { canRemind, id: deliveryId, remindedOn, schoolId, today },
}: {
  remind: Pick<SeenFamiliesWaiting["waiting"][number], "canRemind" | "id" | "remindedOn"> & {
    schoolId: string;
    today: string;
  };
}) {
  const t = useExtracted();

  const { change, pending } = useChange({
    alreadyOpened: t("They just opened it"),
    alreadyReminded: t("Somebody already reminded them today"),
    nobodyToRemind: t("They can’t log in yet, so talk to them in person"),
  });

  if (remindedOn === today) {
    return (
      <span className="flex shrink-0 items-center gap-2 text-sm sm:self-center">
        <DoneMark />
        {t({
          description: "Somebody at school was emailed today that a family waits for them.",
          message: "Reminded today",
        })}
      </span>
    );
  }

  return (
    canRemind && (
      <Button
        busy={pending}
        className="shrink-0 self-center"
        onClick={() => change(() => remindReaderAction({ deliveryId, schoolId }))}
        size="sm"
        variant="outline"
      >
        {t({
          description: "[button] Emails somebody at school that a family waits for their answer.",
          message: "Remind",
        })}
      </Button>
    )
  );
}
