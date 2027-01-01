"use client";

import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { PaperclipIcon, XIcon } from "lucide-react";
import { type TransitionStartFunction } from "react";
import { storeContractFileAction } from "./_actions/store-contract-file";

export type AttachedFile = { fileName: string; fileUrl: string };

const ACCEPTED = "application/pdf,image/jpeg,image/png";

/** The signed contract, sent as soon as it's picked. Its form isn't saved before it's there. */
export function ContractFileField({
  file,
  id,
  onChange,
  onError,
  sending,
  startSending,
}: {
  file: AttachedFile | null;
  id: string;
  onChange: (file: AttachedFile | null) => void;
  onError: (error: string | null) => void;
  sending: boolean;
  startSending: TransitionStartFunction;
}) {
  function send(picked: File | undefined) {
    if (!picked) {
      return;
    }

    startSending(async () => {
      const form = new FormData();
      form.set("file", picked);
      const { data } = await safeAsync(() => storeContractFileAction(form));
      onError(data ? data.error : "The file didn't arrive. Try again.");

      if (data?.file) {
        onChange(data.file);
      }
    });
  }

  if (file) {
    return (
      <div
        className={cn(
          buttonVariants({ size: "lg", variant: "outline" }),
          "pointer-events-none justify-start pe-1 font-normal",
        )}
      >
        <PaperclipIcon aria-hidden="true" className="text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
        <Button
          aria-label={`Remove ${file.fileName}`}
          className="pointer-events-auto"
          onClick={() => onChange(null)}
          size="icon-sm"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
    );
  }

  return (
    <FileButton
      accept={ACCEPTED}
      className="text-muted-foreground w-full justify-start border-dashed font-normal"
      disabled={sending}
      id={id}
      onChange={(event) => {
        send(event.target.files?.[0]);
        event.target.value = "";
      }}
      size="lg"
    >
      {sending ? <Spinner aria-hidden="true" /> : <PaperclipIcon aria-hidden="true" />}
      PDF or photo
    </FileButton>
  );
}
