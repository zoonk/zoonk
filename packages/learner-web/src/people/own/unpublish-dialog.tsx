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
import { useExtracted } from "next-intl";
import { usePageSave } from "./own-page-context";
import { unpublishPageAction } from "./publish-actions";

export function UnpublishDialog({ onClose }: { onClose: () => void }) {
  const t = useExtracted();
  const { isPending, save } = usePageSave();

  return (
    <AlertDialog onOpenChange={(open) => !open && !isPending && onClose()} open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t({
              description: "Asked before somebody takes their own page back from others.",
              message: "Make your page private?",
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t({
              description: "What happens when somebody takes their own page back from others.",
              message: "Nobody else will see it. Everything on it stays here for you.",
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            busy={isPending}
            onClick={() => save({ action: unpublishPageAction, onSaved: onClose })}
          >
            {t({
              description: "Takes somebody's own page back from others.",
              message: "Make it private",
            })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
