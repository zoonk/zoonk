"use client";

import { DropFile } from "@/components/app/drop-file";
import { bringListAction, saveImportAction } from "@/lib/setup-actions";
import { getFoundPath } from "@/lib/setup-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Textarea } from "@zoonk/ui/components/textarea";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Door, Doors } from "../look/doors";
import { StepBack } from "./step-back";
import { StepPage, type StepSchool } from "./step-page";
import { useImportChange } from "./use-import-change";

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

/** Our own list has nothing to ask about, so whoever is only trying goes straight in. */
function ExampleClass({
  disabled,
  grade,
  schoolId,
}: {
  disabled: boolean;
  grade: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useImportChange();

  function addExample() {
    const names = t({
      description:
        "First names of an invented class, for whoever tries Zoonk before bringing their own students. Common ones where this language is spoken, girls and boys. Keep the commas.",
      message: "Ava, Ben, Camila, Daniel, Ella, Felix, Grace, Hugo, Iris, Jonah, Lily, Marcus",
    }).split(/[,、]/u);

    const list = ["Name\tClass", ...names.map((name) => `${name.trim()}\t${grade}`)];

    change(
      async () => {
        const brought = await bringListAction(schoolId, list.join("\n"));

        return brought.status === "ready"
          ? saveImportAction({ importId: brought.importId, schoolId })
          : brought;
      },
      () => router.push("/today"),
    );
  }

  return (
    <Button busy={pending} disabled={disabled} onClick={addExample} size="xl" variant="outline">
      {t("Try it with an example class")}
    </Button>
  );
}

function ListFile({
  bring,
  isReading,
  pdf,
}: {
  bring: (file: File) => void;
  isReading: boolean;
  pdf: boolean;
}) {
  const t = useExtracted();

  return (
    <DropFile busy={isReading} onDrop={bring}>
      {isReading ? (
        <>
          <Spinner aria-hidden="true" className="size-6" />
          <span role="status">{t("Reading your list…")}</span>
        </>
      ) : (
        <>
          <span className="text-lead font-medium pointer-coarse:hidden">
            {t("Drop your list here")}
          </span>
          <FileButton
            accept={pdf ? ".pdf" : ACCEPT}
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
    </DropFile>
  );
}

export function BringPeople({
  alone,
  exampleClass,
  school,
  schoolId,
}: {
  /** A teacher's own list is a few names, so the box to type them leads. */
  alone: boolean;
  /** A class of its grades, for whoever only wants to look around first. */
  exampleClass: string;
  school: StepSchool;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const toWords = useFailureWords();
  const form = useId();
  const [mode, setMode] = useState<"names" | "spreadsheet" | "pdf" | null>(null);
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

  const back = (
    <StepBack
      onBack={() => {
        if (!isReading) {
          setMode(null);
          setFailure(null);
        }
      }}
    />
  );

  const error = failure && <ChangeSaveError expected>{failure}</ChangeSaveError>;

  if (mode === "names") {
    return (
      <StepPage
        start={back}
        school={school}
        picture="writing"
        title={alone ? t("Who’s in your class?") : t("Type or paste names")}
        bar={
          <BottomBar>
            <EnterButton busy={isReading} disabled={!typed.trim()} form={form} type="submit">
              {t("Use these names")}
            </EnterButton>
          </BottomBar>
        }
      >
        <form
          id={form}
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
            autoFocus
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
        </form>
        {error}
      </StepPage>
    );
  }

  if (mode) {
    const pdf = mode === "pdf";

    return (
      <StepPage
        start={back}
        school={school}
        picture={pdf ? "worksheet" : "spreadsheet"}
        title={pdf ? t("Choose a PDF") : t("Choose a spreadsheet")}
      >
        <ListFile bring={bring} isReading={isReading} pdf={pdf} /> {error}
      </StepPage>
    );
  }

  const names = (
    <Door
      kind="writing"
      title={t("Type or paste names")}
      open={{ onClick: () => setMode("names") }}
    />
  );

  return (
    <StepPage
      picture={null}
      wide
      school={school}
      title={t("Where are your classes now?")}
      bar={
        <BottomBar>
          <BottomBarActions
            stackSecondary
            secondary={
              <LearnLink className={buttonVariants({ size: "xl", variant: "ghost" })} href="/today">
                {t({
                  description: "Goes on without bringing the list of students yet.",
                  message: "Not now",
                })}
              </LearnLink>
            }
          >
            <ExampleClass disabled={isReading} grade={exampleClass} schoolId={schoolId} />
          </BottomBarActions>
        </BottomBar>
      }
    >
      <Doors>
        {alone && names}
        <Door
          kind="spreadsheet"
          title={t("A spreadsheet")}
          open={{ onClick: () => setMode("spreadsheet") }}
        />
        {!alone && names}
        <Door kind="worksheet" title={t("A PDF")} open={{ onClick: () => setMode("pdf") }} />
        <Door kind="talk" title={t("Duolingo")} open={{ href: "/classes/duolingo" }} />
      </Doors>
    </StepPage>
  );
}
