"use client";

import { GenerationWait } from "@zoonk/learn/generation/generation-wait";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { PERSON_WORDS_CLASS } from "@zoonk/ui/patterns/person-page/timeline";
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type CvImport } from "./use-cv-import";

/** The file and its bar, in the place its rows will take. */
export function CvReading({ cv: { fileName, isUploading, run } }: { cv: CvImport }) {
  const t = useExtracted();

  return (
    <div
      aria-busy="true"
      className={cn("max-w-form flex w-full flex-col gap-5", PERSON_WORDS_CLASS)}
    >
      <span className="flex items-center gap-2">
        {isUploading ? (
          <Spinner aria-hidden="true" className="size-5" />
        ) : (
          <FileTextIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        )}
        <span className="min-w-0 truncate text-base font-medium tracking-tight">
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
