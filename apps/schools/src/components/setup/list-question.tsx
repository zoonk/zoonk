"use client";

import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type PictureKind } from "../look/kind-stickers";
import { StepPage, type StepSchool } from "./step-page";

/** Whose list it is, and what's done with an answer. */
export type Asking = {
  back?: { href: string; label: string };
  busy: boolean;
  grades: SeenImport["grades"];
  /** They came to learn a language, so the grades too young for one say so. */
  isForLanguage?: boolean;
  languages: readonly string[];
  onAnswer: (answers: Partial<ListAnswers>) => void;
  school: StepSchool;
};

/** One thing a list doesn't say, on a page of its own. */
export function ListQuestion({
  asking: { back, busy, school },
  children,
  line,
  picture = "writing",
  send,
  title,
  wide,
}: {
  asking: Pick<Asking, "back" | "busy" | "school">;
  children: React.ReactNode;
  /** Where the list says it, for a question about one line. */
  line?: React.ReactNode;
  picture?: PictureKind | null;
  /** For an answer that isn't one press: the form its button sends. */
  send?: { form: string; isReady: boolean };
  title: string;
  /** Room for a row of pictures on a computer. */
  wide?: boolean;
}) {
  const t = useExtracted();

  return (
    <StepPage
      back={back}
      bar={
        send && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={busy} disabled={!send.isReady} form={send.form} type="submit">
                {t("Continue")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      line={line}
      picture={picture}
      school={school}
      title={title}
      wide={wide}
    >
      <fieldset aria-busy={busy} className="min-w-0" disabled={busy}>
        {children}
      </fieldset>
    </StepPage>
  );
}

/** Answers of a few words, one press each. */
export function ListChoices({
  asking: { onAnswer },
  choices,
}: {
  asking: Pick<Asking, "onAnswer">;
  choices: readonly { answers: Partial<ListAnswers>; label: string }[];
}) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
      {choices.map(({ answers, label }) => (
        <Button key={label} onClick={() => onAnswer(answers)} size="lg" variant="outline">
          {label}
        </Button>
      ))}
    </div>
  );
}
