"use client";

import { Button } from "@zoonk/ui/components/button";
import { FileUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";

/** What a scanner made of the pile, for a school that has one. */
export function FileButton({
  hasWords,
  isReading,
  onFiles,
}: {
  /** With no camera here, it's the way to read them. */
  hasWords: boolean;
  isReading: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = useExtracted();
  const input = useRef<HTMLInputElement>(null);
  const words = t("Read a file from a scanner");

  return (
    <>
      <input
        accept="application/pdf,image/*"
        className="hidden"
        multiple
        onChange={({ target }) => {
          onFiles([...(target.files ?? [])]);
          target.value = "";
        }}
        ref={input}
        type="file"
      />
      <Button
        aria-label={hasWords ? undefined : words}
        busy={isReading}
        onClick={() => input.current?.click()}
        size={hasWords ? "lg" : "icon-lg"}
        variant="outline"
      >
        <FileUpIcon aria-hidden="true" data-icon={hasWords ? "inline-start" : undefined} />
        {hasWords && words}
      </Button>
    </>
  );
}
