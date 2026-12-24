"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

type OnSend = (form: FormData) => void;

/** What one request to our servers can carry. */
const MAX_BYTES = 4_000_000;

const ACCEPT = ".csv,.tsv,.txt,.xlsx,.ods,.docx,.pdf";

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

/** Sends a picked or dropped file as it is, for us to read. */
function useSendFile(onSend: OnSend): (file: File | undefined) => void {
  const t = useExtracted();

  return (file) => {
    if (!file) {
      return;
    }

    if (file.size > MAX_BYTES) {
      showErrorToast(t("That file is over 4 MB. Leave only the list in it."));
      return;
    }

    const ending = file.name.split(".").at(-1)?.toLowerCase() ?? "";
    const form = new FormData();
    form.set("file", new File([file], file.name, { type: TYPES[ending] ?? file.type }));
    onSend(form);
  };
}

function takeFile({ target }: React.ChangeEvent<HTMLInputElement>): File | undefined {
  const [file] = target.files ?? [];
  target.value = "";
  return file;
}

/** Any file with rows in it, dropped or picked, where there's a pointer to drop it with. */
export function DropList({ onSend, reading }: { onSend: OnSend; reading: boolean }) {
  const t = useExtracted();
  const sendFile = useSendFile(onSend);
  const [over, setOver] = useState(false);

  return (
    <div
      aria-busy={reading}
      className={cn(
        "border-input flex min-h-56 flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 text-center max-lg:hidden",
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

        if (!reading) {
          sendFile(event.dataTransfer.files[0]);
        }
      }}
    >
      {reading ? (
        <>
          <Spinner aria-hidden="true" className="size-6" />
          <span className="font-medium" role="status">
            {t("Reading your list…")}
          </span>
        </>
      ) : (
        <>
          <UploadIcon aria-hidden="true" className="text-muted-foreground size-6" />
          <span className="text-lg font-semibold">{t("Drop any list")}</span>
          <FileButton accept={ACCEPT} onChange={(event) => sendFile(takeFile(event))}>
            {t("Choose a file")}
          </FileButton>
        </>
      )}
    </div>
  );
}

/** The same file from a phone, where nothing is dropped: a row after the easier ways. */
export function PickList({ onSend, reading }: { onSend: OnSend; reading: boolean }) {
  const t = useExtracted();
  const sendFile = useSendFile(onSend);

  return (
    <label
      aria-busy={reading}
      className={cn(
        LIST_ROW_INTERACTIVE_CLASS,
        "has-focus-visible:before:ring-ring/50 cursor-pointer has-focus-visible:before:ring-[3px] lg:hidden",
      )}
    >
      <ListRowIcon>
        {reading ? <Spinner aria-hidden="true" /> : <UploadIcon aria-hidden="true" />}
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{reading ? t("Reading your list…") : t("Choose a file")}</ListRowTitle>
      </ListRowContent>
      <input
        accept={ACCEPT}
        className="sr-only"
        disabled={reading}
        onChange={(event) => sendFile(takeFile(event))}
        type="file"
      />
    </label>
  );
}

/** The same rows typed or pasted, for a list that isn't a file. */
export function PasteList({
  label,
  onSend,
  pending,
  placeholder,
}: {
  label: string;
  onSend: OnSend;
  pending: boolean;
  placeholder: string;
}) {
  const t = useExtracted();
  const id = useId();
  const [text, setText] = useState("");

  return (
    <PageSection>
      <PageSectionTitle>
        <label htmlFor={id}>{label}</label>
      </PageSectionTitle>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData();
          form.set("text", text);
          onSend(form);
        }}
      >
        <Textarea
          className="min-h-28"
          id={id}
          onChange={(event) => setText(event.target.value)}
          placeholder={placeholder}
          value={text}
        />
        {text.trim() !== "" && (
          <EnterButton busy={pending} className="self-start" size="lg" type="submit">
            {t("Continue")}
          </EnterButton>
        )}
      </form>
    </PageSection>
  );
}
