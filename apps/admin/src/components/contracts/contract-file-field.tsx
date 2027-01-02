"use client";

import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { PaperclipIcon, XIcon } from "lucide-react";
import { storeContractFileAction } from "./_actions/store-contract-file";

export type AttachedFile = { fileName: string; fileUrl: string };

const ACCEPTED = "application/pdf,image/jpeg,image/png";

/** Sent as soon as it's picked. Its form waits while it's on its way, or it would go without it. */
export function ContractFileField({
  file,
  id,
  isSending,
  onChange,
  onError,
  onSending,
}: {
  file: AttachedFile | null;
  id: string;
  isSending: boolean;
  onChange: (file: AttachedFile | null) => void;
  onError: (error: string | null) => void;
  onSending: (isSending: boolean) => void;
}) {
  async function send(picked: File | undefined) {
    if (!picked) {
      return;
    }

    onSending(true);
    const form = new FormData();
    form.set("file", picked);
    const { data } = await safeAsync(() => storeContractFileAction(form));
    onSending(false);
    onError(data ? data.error : "The file didn't arrive. Try again.");

    if (data?.file) {
      onChange(data.file);
    }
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
      disabled={isSending}
      id={id}
      onChange={(event) => void send(takeFiles(event.target)[0])}
      size="lg"
    >
      {isSending ? <Spinner aria-hidden="true" /> : <PaperclipIcon aria-hidden="true" />}
      PDF or photo
    </FileButton>
  );
}
