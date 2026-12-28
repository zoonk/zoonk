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
import { type ComponentProps, useState } from "react";

/** Asks once before something that can't simply be put back. */
export function SureDialog({
  action,
  busy,
  description,
  onClose,
  onSure,
  open,
  title,
  variant,
}: Pick<ComponentProps<typeof AlertDialogAction>, "busy" | "variant"> & {
  /** What the button that goes ahead says. */
  action: string;
  description: React.ReactNode;
  onClose: () => void;
  onSure: () => void;
  open: boolean;
  title: string;
}) {
  const t = useExtracted();

  return (
    <AlertDialog onOpenChange={(next) => !next && onClose()} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction busy={busy} enter="off" onClick={onSure} variant={variant}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** What waits for the answer, for a dialog that closes with it. */
export function useSure<Asked>(onSure: (asked: Asked) => void) {
  const [asked, setAsked] = useState<{ what: Asked } | null>(null);
  const onClose = () => setAsked(null);

  return {
    ask: (what: Asked) => setAsked({ what }),
    asked: asked?.what ?? null,
    dialog: {
      onClose,
      onSure: () => {
        onClose();

        if (asked) {
          onSure(asked.what);
        }
      },
      open: asked !== null,
    },
  };
}
