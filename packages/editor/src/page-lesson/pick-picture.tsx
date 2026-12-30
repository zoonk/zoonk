"use client";

import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { ImagesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PICTURE_TYPES, listMedia } from "./read-picture";

/** What a file input or a drop gave, said out loud when none of it is a picture. */
export function useTakeFiles(onFiles: (files: File[]) => void) {
  const t = useExtracted();

  return (files: Iterable<File> | null | undefined) => {
    const all = [...(files ?? [])];
    const media = listMedia(all);

    if (media.length > 0) {
      onFiles(media);
    } else if (all.length > 0) {
      showErrorToast(t("That isn’t a picture or a clip. Try a screenshot, a photo or a video."));
    }
  };
}

export function fileInputProps(take: (files: Iterable<File> | null) => void) {
  return {
    accept: PICTURE_TYPES,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      take([...(event.target.files ?? [])]);
      // The same file can be picked again.
      event.target.value = "";
    },
  };
}

/** A large place to put pictures: a press opens the camera roll or the files, and a drop lands on it. */
export function PicturePlace({
  busy = false,
  children,
  className,
  multiple = false,
  onFiles,
  title,
}: {
  busy?: boolean;
  /** Under its title. */
  children?: React.ReactNode;
  className?: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title: string;
}) {
  const take = useTakeFiles(onFiles);
  const [isOver, setIsOver] = useState(false);

  return (
    <FileButton
      className={cn(
        "bg-muted/30 hover:bg-muted/60 flex h-auto min-h-52 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-dashed px-6 py-10 text-center whitespace-normal shadow-none",
        isOver && "bg-muted border-foreground",
        className,
      )}
      disabled={busy}
      multiple={multiple}
      onDragEnter={() => setIsOver(true)}
      onDragLeave={() => setIsOver(false)}
      onDrop={() => setIsOver(false)}
      {...fileInputProps(take)}
    >
      <ImagesIcon aria-hidden="true" className="text-muted-foreground mb-2 size-6" />
      <span className="text-base font-medium">{title}</span>
      {children && <span className="text-muted-foreground text-sm font-normal">{children}</span>}
    </FileButton>
  );
}
