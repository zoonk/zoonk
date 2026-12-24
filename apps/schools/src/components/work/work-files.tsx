"use client";

import { getWorkFilePath } from "@/lib/school-paths";
import { type ShownWorkFile } from "@zoonk/core/schools/work/hand-in-task";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { FileTextIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A tile's shape: a page of paper. */
export const TILE_CLASS =
  "relative flex aspect-[3/4] flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl";

export function WorkTiles({
  children,
  className,
}: React.PropsWithChildren<{ className?: string }>) {
  return (
    <ul
      className={cn("max-w-column grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4", className)}
    >
      {children}
    </ul>
  );
}

function WorkFile({
  file: { kind, name },
  label,
  workId,
}: {
  file: ShownWorkFile;
  label: string;
  workId: string;
}) {
  const src = getWorkFilePath({ name, workId });

  if (kind === "voice") {
    return (
      <span className="bg-muted flex size-full items-center p-3">
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- A child's own voice for their teacher, which nothing transcribes. */}
        <audio aria-label={label} className="w-full" controls preload="none" src={src} />
      </span>
    );
  }

  return (
    <a
      className="focus-visible:ring-ring/50 bg-muted flex size-full items-center justify-center outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      href={src}
      rel="noreferrer"
      target="_blank"
    >
      {kind === "photo" ? (
        // oxlint-disable-next-line nextjs/no-img-element -- It opens only with this session, so no image service may fetch it.
        <img alt={label} className="size-full object-cover" src={src} />
      ) : (
        <>
          <FileTextIcon aria-hidden="true" className="text-muted-foreground size-7" />
          <span className="sr-only">{label}</span>
        </>
      )}
    </a>
  );
}

/** What was handed in, each opening at full size. With `onRemove` it can still be taken out. */
export function WorkFiles({
  files,
  onRemove,
  workId,
}: {
  files: readonly ShownWorkFile[];
  onRemove?: (name: string) => void;
  workId: string;
}) {
  const t = useExtracted();

  const nameOf = ({ kind }: ShownWorkFile, index: number) => {
    const number = index + 1;

    return {
      file: t("File {number, number}", { number }),
      photo: t("Photo {number, number}", { number }),
      voice: t("Recording {number, number}", { number }),
    }[kind];
  };

  return files.map((file, index) => (
    <li className={TILE_CLASS} key={file.name}>
      <WorkFile file={file} label={nameOf(file, index)} workId={workId} />
      {onRemove && (
        <Button
          aria-label={t("Remove {name}", { name: nameOf(file, index) })}
          className="hit-area bg-background absolute inset-e-2 top-2 rounded-full shadow"
          onClick={() => onRemove(file.name)}
          size="icon-sm"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      )}
    </li>
  ));
}
