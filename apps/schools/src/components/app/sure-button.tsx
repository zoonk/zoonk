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
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type ComponentProps, useState } from "react";

/** Something that can't simply be put back, done once whoever pressed it has read what it does. */
export function SureButton({
  busy,
  children,
  description,
  onSure,
  title,
  ...button
}: Omit<ComponentProps<typeof Button>, "children" | "onClick" | "title"> & {
  busy: boolean;
  /** What the button says, here and in the question. */
  children: string;
  description: React.ReactNode;
  onSure: (close: () => void) => void;
  title: string;
}) {
  const t = useExtracted();
  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <Button {...button} onClick={() => setIsAsking(true)} type="button">
        {children}
      </Button>
      <AlertDialog onOpenChange={setIsAsking} open={isAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              busy={busy}
              enter="off"
              onClick={() => onSure(() => setIsAsking(false))}
            >
              {children}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
