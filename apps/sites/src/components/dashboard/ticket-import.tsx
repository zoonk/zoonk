"use client";

import { importTicketsAction } from "@/lib/dashboard/ticket-actions";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

/** What one request to our servers can carry. */
export const MAX_TICKET_BYTES = 4_000_000;

type Answer = Awaited<ReturnType<typeof importTicketsAction>>;
type Imported = Extract<Answer, { status: "imported" }>;

/** Why nothing came of a file, in words that say what to do about it. */
export function useTicketFailureWords() {
  const t = useExtracted();

  return (status?: Exclude<Answer, Imported>["status"]): string => {
    if (status === "invalid") {
      return t(
        "We couldn’t find the ticket subjects. Export them as a CSV with a “Subject” column.",
      );
    }

    return status === "limited"
      ? t("You already added tickets today. Add more tomorrow.")
      : t("We couldn’t read that file. Try again.");
  };
}

function TicketDrop({ onFile, reading }: { onFile: (file: File) => void; reading: boolean }) {
  const t = useExtracted();
  const [over, setOver] = useState(false);

  return (
    <div
      aria-busy={reading}
      className={cn(
        "border-input flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 py-14 text-center",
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
            {t("Reading your tickets…")}
          </span>
        </>
      ) : (
        <>
          <UploadIcon aria-hidden="true" className="text-muted-foreground size-6" />
          <span className="font-medium">{t("Drop last month’s support tickets")}</span>
          <FileButton
            accept=".csv,text/csv"
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              event.target.value = "";

              if (file) {
                onFile(file);
              }
            }}
          >
            {t("Choose a CSV file")}
          </FileButton>
          <span className="text-muted-foreground text-sm">
            {t("We read only the subjects, and take out names.")}
          </span>
        </>
      )}
    </div>
  );
}

function TicketsFound({ result }: { result: Imported }) {
  const t = useExtracted();
  const most = Math.max(1, ...result.grouped.map((group) => group.count));

  return (
    <PageSection>
      <PageSectionTitle>{t("Your customers keep asking this")}</PageSectionTitle>
      <ListGroup>
        {result.grouped.map(({ count, problemId, title }) => (
          <ListRowLink href={`/dashboard/problems/${problemId}`} key={problemId}>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <Meter as="span" className="h-2 w-20 shrink-0 self-center bg-transparent sm:w-40">
              <MeterFill as="span" className="bg-success" share={count / most} />
            </Meter>
            <ListRowTrailing className="min-w-6 justify-end">{count}</ListRowTrailing>
          </ListRowLink>
        ))}
      </ListGroup>
      {result.read < result.total && (
        <p className="text-muted-foreground text-sm">
          {t("From {read} of your {total} tickets, picked evenly.", {
            read: String(result.read),
            total: String(result.total),
          })}
        </p>
      )}
    </PageSection>
  );
}

/** Turns what a support team already gets asked into problems, before anyone comes to the page. */
export function TicketImport() {
  const t = useExtracted();
  const toWords = useTicketFailureWords();
  const [result, setResult] = useState<Imported | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [reading, startTransition] = useTransition();

  function read(file: File) {
    if (file.size > MAX_TICKET_BYTES) {
      setFailure(t("That file is over 4 MB. Export one month at a time."));
      return;
    }

    setFailure(null);

    startTransition(async () => {
      const { data } = await safeAsync(async () => importTicketsAction(await file.text()));

      if (data?.status !== "imported") {
        setFailure(toWords(data?.status));
      } else if (data.grouped.length === 0) {
        setFailure(t("We didn’t find a question customers repeat in these tickets."));
      } else {
        setResult(data);
      }
    });
  }

  if (result) {
    return <TicketsFound result={result} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <TicketDrop onFile={read} reading={reading} />
      {failure && <ChangeSaveError expected>{failure}</ChangeSaveError>}
    </div>
  );
}
