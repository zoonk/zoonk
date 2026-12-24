"use client";

import { SOURCE_UPLOAD_CONTENT_TYPES } from "@zoonk/core/library/sources/source-limits";
import { FileButton } from "@zoonk/ui/components/file-button";
import { cn } from "@zoonk/ui/lib/utils";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Material } from "./send-document";
import { useReadableFiles } from "./use-readable-files";

const ACCEPTED = [...SOURCE_UPLOAD_CONTENT_TYPES, ".md"].join(",");

/** A file dropped or chosen. */
export function FileDrop({ onPick }: { onPick: (material: Material) => void }) {
  const t = useExtracted();
  const [over, setOver] = useState(false);
  const readFiles = useReadableFiles();

  function take(file: File | undefined) {
    const [material] = readFiles(file ? [file] : []);

    if (material) {
      onPick(material);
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
        take(event.dataTransfer.files[0]);
      }}
    >
      <UploadIcon aria-hidden="true" className="text-muted-foreground size-5" />
      <FileButton
        accept={ACCEPTED}
        onChange={(event) => {
          take(event.target.files?.[0]);
          event.target.value = "";
        }}
      >
        {t("Choose a file")}
      </FileButton>
    </div>
  );
}
