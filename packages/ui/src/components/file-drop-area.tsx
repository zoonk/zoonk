"use client";

import { useFileDrop } from "@zoonk/ui/hooks/use-file-drop";
import { cn } from "@zoonk/ui/lib/utils";
import { Spinner } from "./spinner";

/**
 * A dashed box a file is dropped on, with what it takes and its `FileButton` inside. `busyLabel` says
 * what's happening to the last file, and it takes no other until that's gone.
 */
function FileDropArea({
  busyLabel,
  children,
  className,
  onFile,
}: {
  busyLabel?: string | false;
  children: React.ReactNode;
  className?: string;
  onFile: (file: File) => void;
}) {
  const drop = useFileDrop(([file]) => {
    if (file && !busyLabel) {
      onFile(file);
    }
  });

  return (
    <div
      aria-busy={Boolean(busyLabel)}
      className={cn(
        "border-input data-dragging:bg-muted flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 text-center",
        className,
      )}
      data-slot="file-drop-area"
      {...drop}
    >
      {busyLabel ? (
        <>
          <Spinner aria-hidden="true" className="size-6" />
          <span className="font-medium" role="status">
            {busyLabel}
          </span>
        </>
      ) : (
        children
      )}
    </div>
  );
}

export { FileDropArea };
