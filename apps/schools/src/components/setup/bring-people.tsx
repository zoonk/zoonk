"use client";

import { bringListAction } from "@/lib/setup-actions";
import { getFoundPath } from "@/lib/setup-paths";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { ClipboardPasteIcon, FileSpreadsheetIcon, FileTextIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { StepPage, type StepSchool } from "./step-page";

/** What one request to our servers can carry. */
const MAX_BYTES = 4_000_000;
const ACCEPT = ".xlsx,.xls,.ods,.csv,.tsv,.txt,.pdf,.docx,.html";

type Answer = Awaited<ReturnType<typeof bringListAction>>;

/** Why nothing came of a list, in words that say what works instead. */
function useFailureWords() {
  const t = useExtracted();
  const noNames = t("We didn’t find any names. Check that one column says “Name” at the top.");

  const words: Partial<Record<Answer["status"], string>> = {
    big: t("That list is too big. Bring one part of your school at a time."),
    closed: t(
      "We can’t open this kind of Excel file. Select everything in it, copy it, and paste it here.",
    ),
    empty: noNames,
    nobody: noNames,
    photo: t(
      "We don’t read children’s names from pictures. Bring the file it came from, or type the names here.",
    ),
    unknown: t("We can’t open that file. Try Excel, CSV or PDF, or paste the names here."),
  };

  const other = t("That didn’t go through. Try again.");
  return (status?: Answer["status"]): string => (status && words[status]) ?? other;
}

export function BringPeople({
  alone,
  school,
  schoolId,
}: {
  /** A teacher's own list is a few names, so the box to type them leads. */
  alone: boolean;
  school: StepSchool;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const toWords = useFailureWords();
  const [isOver, setIsOver] = useState(false);
  const [typed, setTyped] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [isReading, startTransition] = useTransition();

  function bring(source: File | string) {
    if (typeof source !== "string" && source.size > MAX_BYTES) {
      setFailure(toWords("big"));
      return;
    }

    setFailure(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => bringListAction(schoolId, source));

      if (data?.status === "ready") {
        // The page left behind stays in memory, and a whole class's names shouldn't stay with it.
        startTransition(() => {
          setTyped("");
          router.push(getFoundPath({ importId: data.importId, schoolId }));
        });
      } else {
        setFailure(toWords(data?.status));
      }
    });
  }

  const paste = (
    <form
      className="flex flex-col items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (typed.trim() && !isReading) {
          bring(typed);
        }
      }}
    >
      <Textarea
        aria-label={t("Names, one on each line")}
        autoFocus={alone}
        className="max-h-80 min-h-32"
        disabled={isReading}
        onChange={(event) => setTyped(event.target.value)}
        placeholder={t({
          description: "An example of names typed one on each line. Keep the line breaks.",
          message: "Ava\nBen\nCamila",
        })}
        spellCheck={false}
        value={typed}
      />
      <Button busy={isReading && typed !== ""} disabled={!typed.trim()} type="submit">
        {t("Use these names")}
      </Button>
    </form>
  );

  return (
    <StepPage school={school} title={alone ? t("Who’s in your class?") : t("Bring your people")}>
      {alone && paste}
      <div
        aria-busy={isReading}
        className={cn(
          "border-input flex min-h-60 flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 py-10 text-center",
          isOver && "bg-muted",
        )}
        onDragLeave={() => setIsOver(false)}
        onDragOver={(event) => {
          event.preventDefault();
          setIsOver(true);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsOver(false);
          const [file] = event.dataTransfer.files;

          if (file && !isReading) {
            bring(file);
          }
        }}
      >
        {isReading ? (
          <>
            <Spinner aria-hidden="true" className="size-6" />
            <span className="font-medium" role="status">
              {t("Reading your list…")}
            </span>
          </>
        ) : (
          <>
            <UploadIcon aria-hidden="true" className="size-6" />
            <span className="text-lead font-medium pointer-coarse:hidden">
              {t("Drop any list")}
            </span>
            <span aria-hidden="true" className="text-muted-foreground flex items-center gap-4">
              <FileSpreadsheetIcon className="size-5" />
              <FileTextIcon className="size-5" />
              <ClipboardPasteIcon className="size-5" />
            </span>
            <FileButton
              accept={ACCEPT}
              onChange={(event) => {
                const [file] = event.target.files ?? [];
                event.target.value = "";

                if (file) {
                  bring(file);
                }
              }}
            >
              {t("Choose a file")}
            </FileButton>
          </>
        )}
      </div>
      {failure && <ChangeSaveError expected>{failure}</ChangeSaveError>}
      {!alone && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">{t("Or paste it")}</h2>
          {paste}
        </section>
      )}
    </StepPage>
  );
}
