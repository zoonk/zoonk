"use client";

import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { MAX_REQUEST_FILE_BYTES } from "@zoonk/utils/upload";
import { shrinkPhoto } from "../lib/goals/shrink-photo";

/** The picture beside a company's, a product's or a school's name, with what changes it. */
export function PictureField({
  accept,
  busy,
  children,
  onPick,
  onRemove,
  words,
}: {
  /** The kinds of picture it takes. */
  accept: string;
  busy: boolean;
  /** The mark as it is now. */
  children: React.ReactNode;
  onPick: (file: File) => void;
  /** Absent while there's none to take off. */
  onRemove?: () => void;
  words: {
    /** On the button that picks a picture. */
    pick: string;
    remove: string;
    /** Of a picture over 4 MB. */
    tooBig: string;
  };
}) {
  /** A phone's photo is often larger than that, and nobody should have to shrink it themselves. */
  async function pick(picked: File) {
    const file = picked.size > MAX_REQUEST_FILE_BYTES ? await shrinkPhoto(picked) : picked;

    if (file.size > MAX_REQUEST_FILE_BYTES) {
      showErrorToast(words.tooBig);
    } else {
      onPick(file);
    }
  }

  return (
    <div aria-busy={busy} className="flex flex-wrap items-center gap-4">
      {children}
      <div className="flex gap-2">
        <FileButton
          accept={accept}
          busy={busy}
          onChange={(event) => {
            const [file] = takeFiles(event.target);

            if (file) {
              void pick(file);
            }
          }}
        >
          {words.pick}
        </FileButton>
        {onRemove && (
          <Button busy={busy} onClick={onRemove} variant="ghost">
            {words.remove}
          </Button>
        )}
      </div>
    </div>
  );
}
