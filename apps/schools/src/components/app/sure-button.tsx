"use client";

import { Button } from "@zoonk/ui/components/button";
import { type ComponentProps, useState } from "react";
import { SureDialog } from "./sure-dialog";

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
  const [isAsking, setIsAsking] = useState(false);

  return (
    <>
      <Button {...button} onClick={() => setIsAsking(true)} type="button">
        {children}
      </Button>
      <SureDialog
        action={children}
        busy={busy}
        description={description}
        onClose={() => setIsAsking(false)}
        onSure={() => onSure(() => setIsAsking(false))}
        open={isAsking}
        title={title}
      />
    </>
  );
}
