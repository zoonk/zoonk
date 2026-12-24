"use client";

import { type seeShownPractice } from "@zoonk/core/practice/shown-to-me";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { answerShownAction } from "./practice-actions";
import { ShownWords } from "./shown-words";
import { usePracticeAction } from "./use-practice-action";

const MAX_CHARACTERS = 1000;

/** The lead reads one, picks a line and says one thing beside it. */
export function AnswerShown({
  company,
  shown,
}: {
  company: string;
  shown: z.output<typeof seeShownPractice.output>;
}) {
  const t = useExtracted();
  const send = usePracticeAction();
  const theirs = shown.words.lines.findIndex(({ side }) => side === "person");
  // One is picked from the start, so it shows that lines can be.
  const [line, setLine] = useState(shown.answerLine ?? (theirs === -1 ? null : theirs));
  const [text, setText] = useState(shown.answer ?? "");
  const isSaved = shown.answer === text.trim() && shown.answerLine === line;

  return (
    <>
      <p className="text-muted-foreground text-sm">
        {t("Pick a line, and say one thing about it")}
      </p>
      <ShownWords
        answer={
          <div className="flex flex-col gap-3">
            <Textarea
              aria-label={t({
                description:
                  "A field beside one line of a practice a colleague showed: what the reader says back about it.",
                message: "One thing about this line",
              })}
              className="min-h-24"
              maxLength={MAX_CHARACTERS}
              onChange={(event) => setText(event.target.value)}
              placeholder={t("One thing about this line")}
              value={text}
            />
            <Button
              busy={send.isBusy}
              className="self-end"
              disabled={text.trim() === "" || isSaved}
              onClick={() =>
                line !== null &&
                send.run(() =>
                  answerShownAction({ answer: text, company, line, shownId: shown.id }),
                )
              }
            >
              {isSaved
                ? t({ description: "A button. The answer to a colleague left.", message: "Sent" })
                : t({
                    description:
                      "A button. Sends what somebody wrote about a practice to the colleague who showed it. {name} is them.",
                    message: "Send to {name}",
                    values: { name: shown.by },
                  })}
            </Button>
          </div>
        }
        answerLine={line}
        lines={shown.words.lines}
        onPick={setLine}
      />
    </>
  );
}
