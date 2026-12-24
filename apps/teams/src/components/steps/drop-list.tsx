"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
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

/** Any file with rows in it, dropped or picked. It's sent as it is, and read by us. */
export function DropList({ onSend, reading }: { onSend: OnSend; reading: boolean }) {
  const t = useExtracted();
  const [over, setOver] = useState(false);

  const onFile = (file: File) => {
    if (file.size > MAX_BYTES) {
      showErrorToast(t("That file is over 4 MB. Leave only the list in it."));
      return;
    }

    const ending = file.name.split(".").at(-1)?.toLowerCase() ?? "";
    const form = new FormData();
    form.set("file", new File([file], file.name, { type: TYPES[ending] ?? file.type }));
    onSend(form);
  };

  return (
    <div
      aria-busy={reading}
      className={cn(
        "border-input flex min-h-56 flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 text-center",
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
        const [file] = event.dataTransfer.files;

        if (file && !reading) {
          onFile(file);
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
          <FileButton
            accept={ACCEPT}
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              event.target.value = "";

              if (file) {
                onFile(file);
              }
            }}
          >
            {t("Choose a file")}
          </FileButton>
        </>
      )}
    </div>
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
