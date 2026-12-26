"use client";

import { readPolicyFileAction } from "@/lib/actions/required-actions";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { safeAsync } from "@zoonk/utils/error";
import { MAX_REQUEST_FILE_BYTES } from "@zoonk/utils/upload";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

const ACCEPT = ".docx,.pdf,.txt";

/** Browsers name a file by its ending or not at all, so the ending decides when they don't. */
const TYPES: Readonly<Record<string, string>> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
  txt: "text/plain",
};

/** Fills the fields under it, so what people will read is looked over before it's saved. */
export function PolicyFile({
  company,
  onRead,
}: {
  company: string;
  onRead: (read: { title: string; words: string }) => void;
}) {
  const t = useExtracted();
  const [reading, startReading] = useTransition();

  const tooBig = t({
    description: "Somebody brought a file with their policy that's too big or too long.",
    message: "That file is too big. Paste the words of your policy instead.",
  });

  const read = (file: File) =>
    startReading(async () => {
      if (file.size > MAX_REQUEST_FILE_BYTES) {
        showErrorToast(tooBig);
        return;
      }

      const [ending = "", ...name] = file.name.split(".").toReversed();
      const form = new FormData();
      const type = TYPES[ending.toLowerCase()] ?? file.type;
      form.set("file", new File([file], file.name, { type }));
      const { data: answer } = await safeAsync(() => readPolicyFileAction(company, form));

      if (answer?.status === "ready") {
        onRead({ title: name.toReversed().join("."), words: answer.data.words });
        return;
      }

      const isTooBig =
        answer?.status === "refused" && (answer.reason === "tooBig" || answer.reason === "tooLong");

      showErrorToast(
        isTooBig
          ? tooBig
          : t({
              description:
                "Somebody brought a file with their policy, such as a scan, and we couldn't read all its words.",
              message: "We couldn’t read all of that file. Paste the words of your policy instead.",
            }),
      );
    });

  return (
    <FileButton
      accept={ACCEPT}
      className="w-fit"
      disabled={reading}
      onChange={(event) => {
        const [file] = takeFiles(event.target);

        if (file) {
          read(file);
        }
      }}
      size="lg"
    >
      {reading ? (
        <Spinner aria-hidden="true" data-icon="inline-start" />
      ) : (
        <UploadIcon aria-hidden="true" data-icon="inline-start" />
      )}
      {t("Choose a file")}
    </FileButton>
  );
}
