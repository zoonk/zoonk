"use client";

import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { FileButton } from "@zoonk/ui/components/file-button";
import { FileDropArea } from "@zoonk/ui/components/file-drop-area";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Material } from "./send-document";

/** A file dropped or chosen. */
export function FileDrop({ onPick }: { onPick: (material: Material) => void }) {
  const t = useExtracted();
  const readFiles = useReadableFiles();

  function take(picked: File | undefined) {
    const [file] = readFiles(picked ? [picked] : []);

    if (file) {
      onPick({ file, kind: "file" });
    }
  }

  return (
    <FileDropArea className="gap-3 px-6 py-10" onFile={take}>
      <UploadIcon aria-hidden="true" className="text-muted-foreground size-5" />
      <FileButton
        accept={SOURCE_UPLOAD_ACCEPT}
        onChange={(event) => take(takeFiles(event.target)[0])}
      >
        {t("Choose a file")}
      </FileButton>
    </FileDropArea>
  );
}
