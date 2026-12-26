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
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePlanChange } from "./use-plan-change";

/** Changes what a school pays, once whoever pressed it has read what that does. */
export function PlanChangeButton({
  change,
  children,
  className,
  description,
  title,
}: {
  change: Parameters<ReturnType<typeof usePlanChange>["send"]>[0];
  /** What the button says, here and in the question. */
  children: string;
  className?: string;
  description: string;
  title: string;
}) {
  const t = useExtracted();
  const { busy, send } = usePlanChange();
  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <Button
        className={className}
        onClick={() => setIsAsking(true)}
        type="button"
        variant="outline"
      >
        {children}
      </Button>
      <AlertDialog onOpenChange={setIsAsking} open={isAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={busy}
              enter="off"
              onClick={() => send(change, () => setIsAsking(false))}
            >
              {children}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
