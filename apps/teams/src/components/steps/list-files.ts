"use client";

import { showErrorToast } from "@zoonk/ui/components/toast";
import { MAX_REQUEST_FILE_BYTES } from "@zoonk/utils/upload";
import { useExtracted } from "next-intl";

type OnSend = (form: FormData) => void;

export const LIST_FILES = ".csv,.tsv,.txt,.xlsx,.ods,.docx,.pdf";

/** Browsers name a file by its ending or not at all, so the ending decides when they don't. */
const TYPES: Readonly<Record<string, string>> = {
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  pdf: "application/pdf",
  tsv: "text/tab-separated-values",
  txt: "text/plain",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export function useSendFile(onSend: OnSend): (file: File | undefined) => void {
  const t = useExtracted();

  return (file) => {
    if (!file) {
      return;
    }

    if (file.size > MAX_REQUEST_FILE_BYTES) {
      showErrorToast(t("That file is over 4 MB. Leave only the list in it."));
      return;
    }

    const ending = file.name.split(".").at(-1)?.toLowerCase() ?? "";
    const form = new FormData();
    form.set("file", new File([file], file.name, { type: TYPES[ending] ?? file.type }));
    onSend(form);
  };
}
