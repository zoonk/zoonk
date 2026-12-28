"use client";

import { remindReaderAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type WaitingLine } from "./use-waiting-lines";

/** Emails whoever has to answer a family that it waits, once a day. */
export function RemindButton({
  isMain = false,
  remind: { canRemind, id: deliveryId, remindedOn, schoolId, today },
}: {
  /** The one thing to do on the page. */
  isMain?: boolean;
  remind: NonNullable<WaitingLine["remind"]>;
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
        className={cn("shrink-0", !isMain && "self-center")}
        onClick={() => change(() => remindReaderAction({ deliveryId, schoolId }))}
        size={isMain ? "lg" : "sm"}
        variant={isMain ? "default" : "outline"}
      >
        {t({
          description: "[button] Emails somebody at school that a family waits for their answer.",
          message: "Remind",
        })}
      </Button>
    )
  );
}
