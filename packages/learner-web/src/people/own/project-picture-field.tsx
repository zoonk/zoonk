"use client";

import { FileButton } from "@zoonk/ui/components/file-button";
import { ProjectPicture } from "@zoonk/ui/patterns/person-page/project-picture";
import { ImageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PICTURE_TYPES } from "./page-picture-request";

/** What stands for something they made, with the way to choose it. */
export function ProjectPictureField({
  imageUrl,
  onPick,
  preview,
}: {
  imageUrl: string | null;
  onPick: (file: File) => void;
  /** The picked file as the browser holds it. */
  preview: string | null;
}) {
  const t = useExtracted();
  const hasPicture = Boolean(preview ?? imageUrl);

  return (
    <div
      className={
        hasPicture
          ? "relative"
          : "border-input flex items-center justify-center rounded-xl border border-dashed py-10"
      }
    >
      {preview ? (
        // oxlint-disable-next-line next/no-img-element -- A file on the person's own device.
        <img alt="" className="bg-muted aspect-3/2 w-full rounded-xl object-cover" src={preview} />
      ) : (
        <ProjectPicture imageUrl={imageUrl} isMain sizes="30rem" />
      )}
      <FileButton
        accept={PICTURE_TYPES}
        className={hasPicture ? "bg-background absolute right-3 bottom-3" : undefined}
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = "";

          if (picked) {
            onPick(picked);
          }
        }}
        size={hasPicture ? "sm" : "default"}
      >
        <ImageIcon aria-hidden="true" />
        {hasPicture
          ? t({ description: "Chooses another picture.", message: "Change" })
          : t({
              description: "Chooses a picture of something somebody made.",
              message: "Add a picture",
            })}
      </FileButton>
    </div>
  );
}
