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

/** Asks once before something that's hard to take back. It stays open until the change went through. */
export function ConfirmDialog({
  action,
  busy,
  children,
  description,
  disabled,
  onClose,
  onConfirm,
  title,
  variant = "destructive",
}: {
  action: string;
  busy: boolean;
  /** A field the change needs, such as a last day. */
  children?: React.ReactNode;
  description?: string;
  /** While what the change needs isn't there. */
  disabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  /** Red, unless nothing is lost. */
  variant?: "default" | "destructive";
}) {
  const t = useExtracted();

  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
      open
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            busy={busy}
            disabled={disabled}
            enter="off"
            onClick={onConfirm}
            variant={variant}
          >
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
