"use client";

import { GenerationWait } from "@zoonk/learn/generation/generation-wait";
import { Spinner } from "@zoonk/ui/components/spinner";
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type CvImport } from "./use-cv-import";

/** The file and its bar, in the place its rows will take. */
export function CvReading({ cv: { fileName, isUploading, run } }: { cv: CvImport }) {
  const t = useExtracted();

  return (
    <div aria-busy="true" className="max-w-form flex w-full flex-col gap-5">
      <span className="flex items-center gap-4">
        <span className="bg-muted text-muted-foreground flex size-12 shrink-0 items-center justify-center rounded-[22%] sm:size-14">
          {isUploading ? (
            <Spinner aria-hidden="true" />
          ) : (
            <FileTextIcon aria-hidden="true" className="size-5" />
          )}
        </span>
        <span className="min-w-0 truncate text-base font-semibold tracking-tight">
          {fileName ??
            t({
              description: "Beside a CV that's being read, once its file's name isn't known.",
              message: "Your CV",
            })}
        </span>
      </span>
      {!isUploading && <GenerationWait kind="cvImport" run={run} />}
    </div>
  );
}
