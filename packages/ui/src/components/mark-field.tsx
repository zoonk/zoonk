"use client";

import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

/** What one request to our servers can carry. */
const MAX_BYTES = 4_000_000;

/** A company's or a school's own mark, with the buttons that put one in and take it off. */
export function MarkField({
  accept,
  color,
  logo,
  name,
  onChange,
  words,
}: {
  /** The kinds of picture it takes. */
  accept: string;
  color: string | null;
  logo: string | null;
  name: string;
  /** Saves the picked one, or takes it off when it's null. The buttons wait for it, and hear what was wrong with it. It says itself when saving failed. */
  onChange: (file: File | null) => Promise<"tooSmall" | "unreadable" | null>;
  words: {
    /** On the button that picks a picture. */
    pick: string;
    remove: string;
    /** Of a picture over 4 MB. */
    tooBig: string;
    tooSmall: string;
    unreadable: string;
  };
}) {
  const [saving, startTransition] = useTransition();

  const change = (file: File | null) => {
    if (file && file.size > MAX_BYTES) {
      showErrorToast(words.tooBig);
      return;
    }

    startTransition(async () => {
      const { data: problem } = await safeAsync(() => onChange(file));

      if (problem) {
        showErrorToast(words[problem]);
      }
    });
  };

  return (
    <div aria-busy={saving} className="flex flex-wrap items-center gap-4">
      <CompanyMark className="size-14" color={color} logo={logo} name={name} />
      <div className="flex gap-2">
        <FileButton
          accept={accept}
          disabled={saving}
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            event.target.value = "";

            if (file) {
              change(file);
            }
          }}
        >
          {words.pick}
        </FileButton>
        {logo && (
          <Button busy={saving} onClick={() => change(null)} variant="ghost">
            {words.remove}
          </Button>
        )}
      </div>
    </div>
  );
}
