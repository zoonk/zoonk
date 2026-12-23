"use client";

import { SOURCE_UPLOAD_CONTENT_TYPES } from "@zoonk/core/library/sources/source-limits";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { cn } from "@zoonk/ui/lib/utils";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type Material } from "./send-document";
import { useReadableFiles } from "./use-readable-files";

const EXAMPLE = "help.example.com";
const ACCEPTED = [...SOURCE_UPLOAD_CONTENT_TYPES, ".md"].join(",");

/** An address to read, or a file dropped or chosen. */
export function PickMaterial({ onPick }: { onPick: (material: Material) => void }) {
  const t = useExtracted();
  const id = useId();
  const [url, setUrl] = useState("");
  const [over, setOver] = useState(false);
  const readFiles = useReadableFiles();
  const typed = url.trim();

  function take(file: File | undefined) {
    const [material] = readFiles(file ? [file] : []);

    if (material) {
      onPick(material);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();

          if (typed) {
            onPick({ kind: "address", url: typed });
          }
        }}
      >
        <Label htmlFor={id}>{t("Website, help center or GitHub folder")}</Label>
        <div className="flex gap-2">
          <Input
            autoCapitalize="none"
            autoComplete="off"
            className="flex-1"
            id={id}
            inputMode="url"
            onChange={(event) => setUrl(event.target.value)}
            placeholder={EXAMPLE}
            spellCheck={false}
            value={url}
          />
          <Button disabled={!typed} type="submit" variant="outline">
            {t({
              description: "[navigation-action] Goes to the next step of adding a document.",
              message: "Next",
            })}
          </Button>
        </div>
      </form>

      <div
        className={cn(
          "border-input flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10",
          over && "bg-muted",
        )}
        onDragLeave={() => setOver(false)}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          take(event.dataTransfer.files[0]);
        }}
      >
        <UploadIcon aria-hidden="true" className="text-muted-foreground size-5" />
        <FileButton
          accept={ACCEPTED}
          onChange={(event) => {
            take(event.target.files?.[0]);
            event.target.value = "";
          }}
        >
          {t("Choose a file")}
        </FileButton>
      </div>
    </div>
  );
}
