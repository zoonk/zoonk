"use client";

import { Surface } from "@zoonk/learn/_components/surface";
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
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePlanChange } from "./use-plan-change";

/** From School to School and lessons, with what's charged now said before it is. */
export function AddLessons({
  dueNow,
  schoolId,
  yearly,
}: {
  /** Null when nothing is, such as during a trial. */
  dueNow: string | null;
  schoolId: string;
  yearly: string;
}) {
  const t = useExtracted();
  const { busy, send } = usePlanChange();
  const [isAsking, setIsAsking] = useState(false);

  return (
    <Surface className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">{t("Lessons each student does on their own")}</h2>
        <p className="text-muted-foreground text-sm">
          {t({
            description: "What a school would pay a year if it added lessons to its plan.",
            message: "{price} a year for everything",
            values: { price: yearly },
          })}
        </p>
      </div>
      <Button onClick={() => setIsAsking(true)} type="button" variant="outline">
        {t({ description: "Adds the lessons to a school's plan.", message: "Add lessons" })}
      </Button>
      <AlertDialog onOpenChange={setIsAsking} open={isAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dueNow
                ? t("Pay {price} now?", { price: dueNow })
                : t("Add lessons to what you pay?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dueNow
                ? t(
                    "It’s the difference for the rest of this year. From the next one, everything is {price} a year.",
                    { price: yearly },
                  )
                : t("Nothing to pay now. From the next payment, everything is {price} a year.", {
                    price: yearly,
                  })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={busy}
              enter="off"
              onClick={() => send({ schoolId, what: "addLessons" }, () => setIsAsking(false))}
            >
              {t({ description: "Adds the lessons to a school's plan.", message: "Add lessons" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Surface>
  );
}
