import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
} from "@zoonk/ui/components/alert-dialog";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";

export function PlanChangeDialog({
  children,
  confirmLabel,
  onCancel,
  onConfirm,
  open,
  saving,
}: {
  children: ReactNode;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  open: boolean;
  saving: boolean;
}) {
  const t = useExtracted();

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next && !saving) {
          onCancel();
        }
      }}
      open={open}
    >
      <AlertDialogContent>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>{t("Cancel")}</AlertDialogCancel>
          <form action={onConfirm} className="contents">
            <AlertDialogAction busy={saving} type="submit">
              {confirmLabel}
            </AlertDialogAction>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
