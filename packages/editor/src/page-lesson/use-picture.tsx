"use client";

import { FileButton } from "@zoonk/ui/components/file-button";
import { ImagePlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { fileInputProps, useTakeFiles } from "./pick-picture";

/** A picture, for a screen that has only words. */
export function UsePicture({ onFiles }: { onFiles: (files: File[]) => void }) {
  const t = useExtracted();
  const take = useTakeFiles(onFiles);

  return (
    <FileButton {...fileInputProps(take)} size="lg">
      <ImagePlusIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description: "Puts a picture where a step of a lesson has only words.",
        message: "Use a picture",
      })}
    </FileButton>
  );
}
