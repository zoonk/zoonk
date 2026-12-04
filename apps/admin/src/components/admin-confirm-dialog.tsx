"use client";

import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { ShortcutKbd } from "@zoonk/ui/components/kbd";
import { SubmitButton } from "@zoonk/ui/patterns/buttons/submit-button";
import { useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * A Server Action that throws when it fails, or one that answers `{ error }` to say why in the
 * dialog. No error closes it. A high-impact write first answers `{ approval }`, and the dialog
 * asks the staff person's passkey to sign it before sending the form again.
 */
type AdminConfirmAction =
  | ((formData: FormData) => Promise<void>)
  | ((formData: FormData) => Promise<Partial<StaffWriteOutcome> & { error: string | null }>);

type ConfirmFormProps = {
  action: AdminConfirmAction;
  /** What the action reads: hidden inputs, a reason, a picked target. */
  children?: React.ReactNode;
  confirmDisabled?: boolean;
  /** The verb alone, the one the title asks about: "Ban", "Reset", "Rewrite". */
  confirmLabel: string;
  /** For what destroys, locks someone out or can't be undone. */
  destructive?: boolean;
  /** Runs once the action succeeded, as the dialog closes: where the page says what it started. */
  onConfirmed?: () => void;
};

/**
 * Asks before anything that spends money, discards work, signs people out or can't be undone. The
 * title names the object ("Ban Ana Souza?") and the description says the consequence in one
 * sentence. It opens from `trigger`, or from `open` when a menu item opens it.
 */
export function AdminConfirmDialog({
  description,
  onOpenChange,
  open,
  sheet = false,
  title,
  trigger,
  ...form
}: ConfirmFormProps & {
  description: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  sheet?: boolean;
  title: string;
  trigger?: React.ReactElement;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const setOpen = onOpenChange ?? setOwnOpen;

  const confirmForm = (
    <ConfirmForm
      {...form}
      onConfirmed={() => {
        form.onConfirmed?.();
        setOpen(false);
      }}
      sheet={sheet}
    />
  );

  if (sheet) {
    return (
      <Drawer onOpenChange={setOpen} open={open ?? ownOpen}>
        <DrawerPopup>
          <DrawerHeader closeLabel="Close">
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>

          <DrawerContent>{confirmForm}</DrawerContent>
        </DrawerPopup>
      </Drawer>
    );
  }

  return (
    <AlertDialog onOpenChange={setOpen} open={open ?? ownOpen}>
      {trigger ? <AlertDialogTrigger render={trigger} /> : null}

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        {confirmForm}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ConfirmForm({
  action,
  children,
  confirmDisabled = false,
  confirmLabel,
  destructive = false,
  onConfirmed,
  sheet,
}: ConfirmFormProps & { onConfirmed: () => void; sheet: boolean }) {
  const [state, formAction] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const result = await submitWithPasskey(
        async (data: FormData) => (await action(data)) ?? { error: null },
        formData,
      );

      const { error } = result;

      if (!error) {
        onConfirmed();
      }

      return { error, submissionId: previous.submissionId + 1 };
    },
    initialState: { error: null, submissionId: 0 },
    report: "inline",
  });

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {children}

      <div className="-mt-3 flex flex-col gap-2">
        {/* Always a line tall, so the dialog doesn't grow when the action fails. */}
        <p
          aria-live="polite"
          className="text-destructive-text min-h-4 text-xs"
          key={state.submissionId}
        >
          {state.error}
        </p>

        <AlertDialogFooter>
          {sheet ? (
            <DrawerClose render={<Button size="lg" variant="outline" />}>Cancel</DrawerClose>
          ) : (
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          )}
          <ConfirmButton destructive={destructive} disabled={confirmDisabled}>
            {confirmLabel}
          </ConfirmButton>
        </AlertDialogFooter>
      </div>
    </form>
  );
}

/**
 * Destructive actions only use the form's native keyboard behavior. They do not bind a dialog-wide shortcut.
 */
function ConfirmButton({
  children,
  destructive,
  disabled,
}: {
  children: React.ReactNode;
  destructive: boolean;
  disabled: boolean;
}) {
  const status = useFormStatus();

  if (destructive) {
    return (
      <SubmitButton
        className="w-auto"
        disabled={disabled}
        keyHint={<ShortcutKbd shortcut="main" />}
        size="lg"
        variant="destructive"
      >
        {children}
      </SubmitButton>
    );
  }

  return (
    <EnterButton busy={status.pending} disabled={disabled} type="submit">
      {children}
    </EnterButton>
  );
}
