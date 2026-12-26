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
  children?: React.ReactNode;
  description?: string;
  disabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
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
