"use client";

import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { FileButton } from "@zoonk/ui/components/file-button";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { cn } from "@zoonk/ui/lib/utils";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Material } from "./send-document";

/** A file dropped or chosen. */
export function FileDrop({ onPick }: { onPick: (material: Material) => void }) {
  const t = useExtracted();
  const [over, setOver] = useState(false);
  const readFiles = useReadableFiles();

  function take(files: readonly File[]) {
    const [file] = readFiles(files.slice(0, 1));

    if (file) {
      onPick({ file, kind: "file" });
    }
  }

  return (
    <div
      className={cn(
        "border-input flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10",
        over && "bg-muted",
      )}
      onDragLeave={() => setOver(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        take([...event.dataTransfer.files]);
      }}
    >
      <UploadIcon aria-hidden="true" className="text-muted-foreground size-5" />
      <FileButton accept={SOURCE_UPLOAD_ACCEPT} onChange={(event) => take(takeFiles(event.target))}>
        {t("Choose a file")}
      </FileButton>
    </div>
  );
}
