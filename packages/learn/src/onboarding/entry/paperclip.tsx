"use client";

import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACCEPTED_FILES } from "./use-attach-material";

const PAPERCLIP_CLASS = "text-muted-foreground me-auto shrink-0 @xl:ms-0 @xl:me-0";

/**
 * Opens the picker itself: a phone's picker already offers the camera, photos and files. A box with
 * words of its own names it in them (`label`).
 */
export function Paperclip({
  canAttach,
  full,
  label: ownLabel,
  onAsk,
  onFiles,
  ref,
}: {
  canAttach: boolean;
  full: boolean;
  label?: string;
  onAsk: () => void;
  onFiles: (files: File[]) => void;
  ref?: React.Ref<HTMLInputElement & HTMLButtonElement>;
}) {
  const t = useExtracted();
  const label = ownLabel ?? t("Add a file or a photo");

  if (!canAttach) {
    return (
      <Button
        aria-label={label}
        className={PAPERCLIP_CLASS}
        edge="start"
        onClick={onAsk}
        ref={ref}
        size="icon-lg"
        type="button"
        variant="ghost"
      >
        <PaperclipIcon aria-hidden="true" />
      </Button>
    );
  }

  return (
    <FileButton
      accept={ACCEPTED_FILES}
      aria-label={label}
      className={PAPERCLIP_CLASS}
      disabled={full}
      edge="start"
      multiple
      onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = "";
        onFiles(files);
      }}
      ref={ref}
      size="icon-lg"
      variant="ghost"
    >
      <PaperclipIcon aria-hidden="true" />
    </FileButton>
  );
}
