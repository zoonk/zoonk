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

/**
 * Asks before something that can't be undone in one press, or that spends. Anything else happens at
 * the press.
 */
export function ConfirmDialog({
  busy,
  children,
  confirm,
  description,
  onConfirm,
  onOpenChange,
  open,
  title,
  variant,
}: {
  busy: boolean;
  /** What it costs, when it spends. */
  children?: React.ReactNode;
  /** The button's words: what it does. */
  confirm: string;
  description?: React.ReactNode;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
  variant?: React.ComponentProps<typeof AlertDialogAction>["variant"];
}) {
  const t = useExtracted();

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction busy={busy} enter="off" onClick={onConfirm} variant={variant}>
            {confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
