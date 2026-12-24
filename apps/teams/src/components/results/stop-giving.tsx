"use client";

import { stopGivingAction } from "@/components/give/give-actions";
import { useChange } from "@/components/use-change";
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
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Nobody new gets it. What somebody began they finish. */
export function StopGiving({
  assignmentId,
  company,
  title,
}: {
  assignmentId: string;
  company: string;
  title: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const { change, pending } = useChange();

  const refusals = {
    alsoSomebodyElses: t({
      description:
        "Somebody can't stop giving a course, since it's for people they don't lead too.",
      message: "It’s for another team too. Ask whoever runs training.",
    }),
  };

  const label = t({
    description: "[button] A team stops getting a course. {title} is the course.",
    message: "Stop giving {title}",
    values: { title },
  });

  return (
    <>
      <Button aria-label={label} onClick={() => setIsOpen(true)} size="icon" variant="ghost">
        <XIcon aria-hidden="true" className="text-muted-foreground" />
      </Button>
      <AlertDialog onOpenChange={setIsOpen} open={isOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{label}</AlertDialogTitle>
            <AlertDialogDescription>
              {t({
                description: "What happens when a team stops getting a course.",
                message: "It leaves whoever hasn’t begun. Whoever has can finish.",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={pending}
              onClick={() =>
                change(() => stopGivingAction({ company, input: { assignmentId } }), {
                  onReady: () => setIsOpen(false),
                  refusals,
                })
              }
            >
              {t({ description: "[button] Stops giving a course to a team.", message: "Stop" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
