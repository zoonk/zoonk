"use client";

import { Button } from "@zoonk/ui/components/button";
import { DrawerClose, DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { cn } from "@zoonk/ui/lib/utils";
import { startTransition } from "react";

/** A form that fills a drawer: its fields, then what went wrong beside the way out and the button that sends it. */
export function AdminSheetForm({
  children,
  className,
  disabled,
  hint,
  isSending,
  onSend,
  problem,
  submissionId,
  submit,
}: {
  children: React.ReactNode;
  className: string;
  disabled: boolean;
  /** Said where a problem would be, while there is none. */
  hint?: React.ReactNode;
  isSending: boolean;
  onSend: (formData: FormData) => void;
  problem: string | null;
  submissionId: number;
  /** What the button says. */
  submit: string;
}) {
  return (
    <form
      className="contents"
      // React resets a form after its action, and a select would go back to its first option.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => onSend(formData));
      }}
    >
      <DrawerContent className={className}>{children}</DrawerContent>

      <DrawerFooter
        note={
          // Always a line tall, so the sheet doesn't grow when something fails.
          <p
            aria-live="polite"
            className={cn("min-h-5 text-sm", problem && "text-destructive-text")}
            key={submissionId}
          >
            {problem ?? hint}
          </p>
        }
      >
        <DrawerClose
          render={
            <Button size="lg" variant="outline">
              Cancel
            </Button>
          }
        />
        <EnterButton busy={isSending} disabled={disabled} type="submit">
          {submit}
        </EnterButton>
      </DrawerFooter>
    </form>
  );
}
