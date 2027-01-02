"use client";

import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { cn, mergeRefs } from "@zoonk/ui/lib/utils";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const PAPERCLIP_CLASS = "text-muted-foreground me-auto shrink-0 @xl:me-0";

/**
 * Opens the picker itself: a phone's picker already offers the camera, photos and files. A box with
 * words of its own names it in them (`label`).
 */
export function Paperclip({
  canAttach,
  children,
  edge,
  variant,
  size,
  full,
  label: ownLabel,
  multiple = true,
  onAsk,
  onFiles,
  ref,
}: {
  canAttach: boolean;
  children?: React.ReactNode;
  /** Where it opens its row, so its ink sits on the box's own edge. */
  edge?: "start";
  variant?: "outline" | "default";
  size?: "lg" | "sm";
  full: boolean;
  label?: string;
  multiple?: boolean;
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
        edge={edge}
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

  // A file chosen before hydration is still on the input. Clear it before a replayed change.
  const take = (input: HTMLInputElement | null) => {
    if (input?.files?.length) {
      onFiles(takeFiles(input));
    }
  };

  return (
    <FileButton
      accept={SOURCE_UPLOAD_ACCEPT}
      aria-label={children ? undefined : label}
      className={
        children
          ? cn(
              "h-auto max-w-full py-1 whitespace-normal",
              size === "sm" ? "min-h-7.5" : "min-h-control",
            )
          : PAPERCLIP_CLASS
      }
      disabled={full}
      edge={edge}
      multiple={multiple}
      onChange={(event) => take(event.target)}
      ref={mergeRefs(ref, take)}
      size={size ?? "icon-lg"}
      variant={variant ?? "ghost"}
    >
      {children ?? <PaperclipIcon aria-hidden="true" />}
    </FileButton>
  );
}
