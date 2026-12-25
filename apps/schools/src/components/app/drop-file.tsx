"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";

/** Where a file is dropped, around the button that picks one. */
export function DropFile({
  busy,
  children,
  className,
  onDrop,
}: {
  /** One is on its way, so another isn't taken. */
  busy: boolean;
  children: React.ReactNode;
  className?: string;
  onDrop: (file: File) => void;
}) {
  const [isOver, setIsOver] = useState(false);

  return (
    <div
      aria-busy={busy}
      className={cn(
        "border-input flex min-h-60 flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 py-10 text-center",
        isOver && "bg-muted",
        className,
      )}
      onDragLeave={() => setIsOver(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsOver(false);
        const [file] = event.dataTransfer.files;

        if (file && !busy) {
          onDrop(file);
        }
      }}
    >
      {children}
    </div>
  );
}
