"use client";

import { stopAnsweringAction } from "@/lib/admission-actions";
import { useChange } from "@/lib/use-change";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Two adults answer a teacher's students, so with one gone none of them gets in. */
export function StopAnswering({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button size="lg" variant="ghost" />}>
        {t({
          description:
            "[button] An adult who students can ask for doesn't want to be that anymore.",
          message: "Stop answering",
        })}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Stop answering these students?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("They can’t log in until their teacher finds somebody else.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            busy={pending}
            onClick={() => change(() => stopAnsweringAction(schoolId))}
          >
            {t({
              description:
                "[button] An adult who students can ask for doesn't want to be that anymore.",
              message: "Stop answering",
            })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
