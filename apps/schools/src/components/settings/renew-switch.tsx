"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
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
import { Button } from "@zoonk/ui/components/button";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePlanChange } from "./use-plan-change";

/** Stops a plan at the end of what was paid, with what happens after said first, or takes that back. */
export function RenewSwitch({
  schoolId,
  stops,
  until,
}: {
  schoolId: string;
  stops: boolean;
  until: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { busy, send } = usePlanChange();
  const [isAsking, setIsAsking] = useState(false);
  const day = formatIsoDate({ isoDate: until, locale, today: until, year: "always" });

  if (stops) {
    return (
      <Button
        busy={busy}
        className="self-start"
        onClick={() => send({ schoolId, what: "renewAgain" })}
        size="lg"
        type="button"
      >
        {t({ description: "Takes back stopping a plan, so it renews.", message: "Keep our plan" })}
      </Button>
    );
  }

  const stop = t({
    description: "Stops a plan from being paid again. It goes on until its last day.",
    message: "Stop renewing",
  });

  return (
    <>
      <Button
        className="self-start"
        onClick={() => setIsAsking(true)}
        type="button"
        variant="outline"
      >
        {stop}
      </Button>
      <AlertDialog onOpenChange={setIsAsking} open={isAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Stop on {day}?", { day })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "You won’t be charged again. After that day everything works for 30 days more, and then you have 90 days to take your records.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={busy}
              enter="off"
              onClick={() => send({ schoolId, what: "stop" }, () => setIsAsking(false))}
            >
              {stop}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
