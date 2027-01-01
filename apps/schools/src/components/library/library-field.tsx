"use client";

import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CameraIcon, PaperclipIcon, SearchIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const ACCEPT = ".pdf,.docx,.pptx,.txt,.md,image/jpeg,image/png,image/webp";

/** A file on a computer, and on a phone a photo of a page too. */
function PickFile({
  children,
  className,
  onFile,
}: {
  children: React.ReactNode;
  className: string;
  onFile: (file: File) => void;
}) {
  const t = useExtracted();

  return (
    <FileButton
      accept={ACCEPT}
      aria-label={t("A file or a photo of a page")}
      className={className}
      onChange={(event) => {
        const [file] = event.target.files ?? [];
        event.target.value = "";

        if (file) {
          onFile(file);
        }
      }}
      size="icon-lg"
      variant="ghost"
    >
      {children}
    </FileButton>
  );
}

/** The one field for whatever somebody teaches: a code, a topic, a sentence, or a file and a photo of a page. */
export function LibraryField({
  isPending,
  label,
  onEnter,
  onFile,
  onType,
  typed,
}: {
  isPending: boolean;
  label: string;
  onEnter?: () => void;
  /** Left out for whoever may not have lessons made from a file. */
  onFile?: (file: File) => void;
  onType: (typed: string) => void;
  typed: string;
}) {
  const t = useExtracted();

  return (
    <InputGroup className="bg-card h-14 rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)] sm:h-16">
      <InputGroupAddon className="ps-4 sm:ps-5">
        {isPending ? (
          <Spinner aria-hidden="true" className="size-5" />
        ) : (
          <SearchIcon aria-hidden="true" className="size-5" />
        )}
      </InputGroupAddon>
      <InputGroupInput
        aria-label={label}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        className="text-lg sm:text-xl"
        enterKeyHint="search"
        onChange={(event) => onType(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            onEnter?.();
          }
        }}
        placeholder={label}
        spellCheck={false}
        type="text"
        value={typed}
      />
      <InputGroupAddon align="inline-end" className="pe-2 sm:pe-3">
        {typed ? (
          <Button
            aria-label={t("Start over")}
            onClick={() => onType("")}
            size="icon-lg"
            type="button"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : (
          onFile && (
            <>
              <PickFile className="max-sm:hidden" onFile={onFile}>
                <PaperclipIcon aria-hidden="true" />
              </PickFile>
              <PickFile className="sm:hidden" onFile={onFile}>
                <CameraIcon aria-hidden="true" />
              </PickFile>
            </>
          )
        )}
      </InputGroupAddon>
    </InputGroup>
  );
}
