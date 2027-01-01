"use client";

import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { MAX_REQUEST_FILE_BYTES } from "@zoonk/utils/upload";
import { useExtracted } from "next-intl";
import { shrinkPhoto } from "../lib/goals/shrink-photo";

/** Why a file can't be the picture beside a name. Any other failure isn't the file's. */
export function usePictureProblems(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    tooSmall: t("That picture is too small to look sharp. Choose a larger one."),
    unreadable: t("We couldn’t open that picture. Try a PNG or JPEG."),
  };
}

/** The picture beside a company's or a product's name, with what changes it. */
export function PictureField({
  busy,
  children,
  label,
  onPick,
  onRemove,
}: {
  busy: boolean;
  /** The mark as it is now. */
  children: React.ReactNode;
  label: string;
  onPick: (file: File) => void;
  /** Absent while there's none to take off. */
  onRemove?: () => void;
}) {
  const t = useExtracted();

  /** A phone's photo is often larger than that, and nobody should have to shrink it themselves. */
  async function pick(picked: File) {
    const file = picked.size > MAX_REQUEST_FILE_BYTES ? await shrinkPhoto(picked) : picked;

    if (file.size > MAX_REQUEST_FILE_BYTES) {
      showErrorToast(t("That picture is over 4 MB. Choose a smaller one."));
    } else {
      onPick(file);
    }
  }

  return (
    <div aria-busy={busy} className="flex flex-wrap items-center gap-4">
      {children}
      <div className="flex gap-2">
        <FileButton
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          disabled={busy}
          onChange={(event) => {
            const [file] = takeFiles(event.target);

            if (file) {
              void pick(file);
            }
          }}
        >
          {label}
        </FileButton>
        {onRemove && (
          <Button busy={busy} onClick={onRemove} variant="ghost">
            {t({
              description: "[company-content] Takes the picture beside a name off.",
              id: "removeCompanyContent",
              message: "Remove",
            })}
          </Button>
        )}
      </div>
    </div>
  );
}
