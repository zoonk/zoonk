"use client";

import { type MessageAddress, sendAnswerFile } from "@/lib/message-requests";
import { type StoredFile } from "@zoonk/core/schools/messages/message-files";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { MAX_WORK_FILE_MB, WORK_DOCUMENTS } from "@zoonk/core/schools/work/work-file-names";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { CameraIcon, RotateCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type Said } from "./say-more";

/** Why one didn't go, in words that say what would. */
function useWhyNotSent(): (status: string | undefined) => string {
  const t = useExtracted();

  return (status) => {
    if (status === "tooBig") {
      return t("That file is too big. The most is {size, number} MB.", { size: MAX_WORK_FILE_MB });
    }

    return status === "unreadable"
      ? t("We couldn’t read that file. Try again, or try a PDF.")
      : t("That file didn’t get through. Try again.");
  };
}

/** A page that didn't get through, with where the school put it when only the answer that names it got lost. */
type Paper = { file: File; stored: StoredFile | null };

/** Every page of the paper the school asked for, or of a doctor's note for a child who's sick, each kept as it arrives. */
export function SendPapers({
  address,
  message: { answer, kind, language, ours },
  onSent,
}: {
  address: MessageAddress;
  message: SeenMessage;
  onSent: (said: Said & { file: StoredFile }) => Promise<boolean>;
}) {
  const sayWhyNot = useWhyNotSent();
  const t = useExtracted();
  const [isSending, startSending] = useTransition();
  const [unsent, setUnsent] = useState<readonly Paper[]>([]);
  const isMain = kind === "file" && !answer?.papers.length;

  if (!ours.sendPaper) {
    return null;
  }

  const keepFile = async ({ file, stored }: Paper): Promise<StoredFile | null | "refused"> => {
    if (stored) {
      return stored;
    }

    const { data: sent } = await safeAsync(() => sendAnswerFile(address, file));

    if (sent?.status === "ready") {
      return sent.file;
    }

    showErrorToast(sayWhyNot(sent?.status));
    return sent?.status === "tooBig" || sent?.status === "unreadable" ? "refused" : null;
  };

  /** What's left to send again: nothing once the school has it, or never will. */
  const sendOne = async (paper: Paper): Promise<Paper | null> => {
    const stored = await keepFile(paper);

    if (stored === "refused") {
      return null;
    }

    const said = { choice: null, file: stored, voice: null, words: null };
    const { data: isIn } = await safeAsync(async () => stored && onSent({ ...said, file: stored }));
    return isIn ? null : { ...paper, stored };
  };

  const send = (papers: readonly Paper[]) =>
    startSending(async () => {
      setUnsent((before) => before.filter((paper) => !papers.includes(paper)));

      for (const paper of papers) {
        // oxlint-disable-next-line no-await-in-loop -- Pages arrive in the order they were picked.
        const left = await sendOne(paper);

        if (left) {
          setUnsent((before) => [...before, left]);
        }
      }
    });

  const button = (
    <label
      className={cn(
        buttonVariants({ size: "lg", variant: isMain ? "default" : "outline" }),
        "has-focus-visible:ring-ring/50 min-h-15 w-full cursor-pointer text-lg has-focus-visible:ring-[3px]",
      )}
    >
      {isSending ? <Spinner aria-hidden="true" /> : <CameraIcon aria-hidden="true" />}
      <span dir={getTextDirection(language)} lang={language}>
        {ours.sendPaper}
      </span>
      <input
        accept={`${WORK_DOCUMENTS},image/*`}
        className="sr-only"
        disabled={isSending}
        multiple
        onChange={({ target }) => {
          send([...(target.files ?? [])].map((file) => ({ file, stored: null })));
          target.value = "";
        }}
        type="file"
      />
    </label>
  );

  if (unsent.length === 0) {
    return button;
  }

  return (
    <div className="flex flex-col items-start gap-3">
      {button}
      <Button
        disabled={isSending}
        icon={<RotateCwIcon aria-hidden="true" />}
        onClick={() => send(unsent)}
        size="lg"
        variant="outline"
      >
        {t("Try again")}
      </Button>
    </div>
  );
}
