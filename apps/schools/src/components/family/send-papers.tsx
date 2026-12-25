"use client";

import { type MessageAddress, sendAnswerFile } from "@/lib/message-requests";
import { type StoredFile } from "@zoonk/core/schools/messages/message-files";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { MAX_WORK_FILE_MB, WORK_DOCUMENTS } from "@zoonk/core/schools/work/work-file-names";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { CameraIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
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

/** Every page of the paper the school asked for, or of a doctor's note for a child who's sick, each kept as it arrives. */
export function SendPapers({
  address,
  message: { answer, kind, language, ours },
  onSent,
}: {
  address: MessageAddress;
  message: SeenMessage;
  onSent: (said: Said & { file: StoredFile }) => Promise<void>;
}) {
  const sayWhyNot = useWhyNotSent();
  const [isSending, startSending] = useTransition();
  const isMain = kind === "file" && !answer?.papers.length;

  if (!ours.sendPaper) {
    return null;
  }

  const send = (files: readonly File[]) =>
    startSending(async () => {
      for (const file of files) {
        // oxlint-disable-next-line no-await-in-loop -- Pages arrive in the order they were picked.
        const { data: stored } = await safeAsync(() => sendAnswerFile(address, file));

        if (stored?.status === "ready") {
          const said = { choice: null, file: stored.file, voice: null, words: null };
          // oxlint-disable-next-line no-await-in-loop -- The same.
          await safeAsync(() => onSent(said));
        } else {
          showErrorToast(sayWhyNot(stored?.status));
        }
      }
    });

  return (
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
          send([...(target.files ?? [])]);
          target.value = "";
        }}
        type="file"
      />
    </label>
  );
}
