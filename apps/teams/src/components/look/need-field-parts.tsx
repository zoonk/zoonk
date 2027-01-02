"use client";

import { useFormSent } from "@/components/use-form-sent";
import { AttachedChips } from "@zoonk/learn/onboarding/entry/attached-chips";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon, PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";

const MOST_WORDS = 500;

export function NeedFieldInput({
  isLarge,
  ...props
}: {
  defaultValue?: string;
  id: string;
  isLarge: boolean;
  placeholder: string;
}) {
  const kept = useKeptTyping(props);

  return (
    <input
      autoComplete="off"
      className={cn(
        "placeholder:text-muted-foreground w-full min-w-0 flex-1 bg-transparent text-ellipsis outline-none",
        // On a phone the sentence's start lies over it, so a press there types too.
        isLarge ? "h-11" : "h-13 pt-5 @xl/need:h-11 @xl/need:pt-0",
      )}
      enterKeyHint="go"
      maxLength={MOST_WORDS}
      name="need"
      {...props}
      {...kept}
    />
  );
}

/** The form sends what the picker holds, so taking a file out takes it out of the picker. */
function keepFiles(input: HTMLInputElement, files: readonly File[]) {
  const kept = new DataTransfer();

  for (const file of files) {
    kept.items.add(file);
  }

  input.files = kept.files;
}

export function NeedFieldFiles({ accept, isLarge }: { accept: string; isLarge: boolean }) {
  const t = useExtracted();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<readonly File[]>([]);

  const remove = (id: string) => {
    const left = files.filter((_, index) => String(index) !== id);

    if (input.current) {
      keepFiles(input.current, left);
    }

    setFiles(left);
  };

  return (
    <>
      <FileButton
        accept={accept}
        className={cn(
          "text-muted-foreground",
          isLarge && "-ms-2 me-auto @xl/need:ms-0 @xl/need:me-0",
        )}
        multiple
        name="files"
        onChange={(event) => setFiles([...(event.currentTarget.files ?? [])])}
        ref={input}
        size="icon-bar"
        variant="ghost"
      >
        <PaperclipIcon aria-hidden="true" />
        <span className="sr-only">{t("Add a file")}</span>
      </FileButton>
      {files.length > 0 && (
        <div className="order-last basis-full pt-1 pb-1">
          <AttachedChips
            items={files.map((file, index) => ({
              id: String(index),
              kind: "file",
              readStatus: "readable",
              title: file.name,
            }))}
            onRemove={remove}
          />
        </div>
      )}
    </>
  );
}

export function NeedFieldSubmit({ isLarge, isPosted }: { isLarge: boolean; isPosted: boolean }) {
  const t = useExtracted();
  const button = useRef<HTMLButtonElement>(null);
  const isSent = useFormSent(button);
  const { pending } = useFormStatus();

  return (
    <Button
      busy={isPosted ? isSent : pending}
      className={cn("ms-auto shrink-0", !isLarge && "px-3 @xl/need:px-4")}
      ref={button}
      size="lg"
      type="submit"
    >
      <ChevronRightIcon
        aria-hidden="true"
        className={isLarge ? "hidden" : "size-5 @xl/need:hidden"}
      />
      <span className={isLarge ? undefined : "sr-only @xl/need:not-sr-only"}>
        {t({
          description:
            "[navigation-action] Beside a sentence somebody finished, such as “Our team needs to handle refunds”: goes on to what it could be, before anything is made or paid.",
          message: "Next",
        })}
      </span>
    </Button>
  );
}
