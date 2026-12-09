"use client";

import { MAX_LINK_LENGTH } from "@zoonk/core/library/sources/source-contract";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

export function PasteLink({ onAdd, pending }: { onAdd: (url: string) => void; pending: boolean }) {
  const t = useExtracted();
  const inputId = useId();
  const [url, setUrl] = useState("");
  const trimmed = url.trim();

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();

        if (trimmed) {
          onAdd(trimmed);
        }
      }}
    >
      <label className="sr-only" htmlFor={inputId}>
        {t("Link")}
      </label>
      <Input
        autoFocus
        id={inputId}
        inputMode="url"
        maxLength={MAX_LINK_LENGTH}
        onChange={(event) => setUrl(event.target.value)}
        placeholder={t("https://… an article, a class page or a PDF")}
        type="url"
        value={url}
      />
      <Button
        className="self-start"
        disabled={pending || !trimmed}
        focusableWhenDisabled
        size="sm"
        type="submit"
        variant="outline"
      >
        {t("Add link")}
      </Button>
    </form>
  );
}
