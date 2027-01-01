"use client";

import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LocalPhoto } from "./local-photo";
import { type WorkUploads } from "./use-work-files";
import { TILE_CLASS } from "./work-files";

/** What's still on its way to the school, and what didn't get there, after what's already in. */
export function SendingFiles({
  uploads: { add, discard, pending, unsent },
}: {
  uploads: WorkUploads;
}) {
  const t = useExtracted();

  return (
    <>
      {unsent.map(({ file, id }) => (
        <li className={cn(TILE_CLASS, "bg-muted")} key={id}>
          {file.type.startsWith("image/") ? (
            <LocalPhoto
              alt={file.name}
              className="absolute inset-0 size-full object-cover"
              file={file}
            />
          ) : (
            <span className="max-w-full truncate px-3 text-sm">{file.name}</span>
          )}
          <Button
            className="bg-background absolute bottom-3 shadow"
            onClick={() => {
              discard(id);
              add([file]);
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("Try again")}
          </Button>
          <Button
            aria-label={t("Remove {name}", { name: file.name })}
            className="hit-area bg-background absolute inset-e-2 top-2 rounded-full shadow"
            onClick={() => discard(id)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        </li>
      ))}
      {Array.from({ length: pending }, (_, index) => (
        <li className={cn(TILE_CLASS, "bg-muted")} key={index}>
          <Spinner aria-label={t("Adding your file")} />
        </li>
      ))}
    </>
  );
}
