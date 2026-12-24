"use client";

import { type seeShownPractice } from "@zoonk/core/practice/shown-to-me";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { answerShownAction } from "./practice-actions";
import { ShownWords } from "./shown-words";
import { usePracticeAction } from "./use-practice-action";

const MAX_CHARACTERS = 1000;

/** The lead reads one, picks a line and says one thing about it. */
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
      <ShownWords answerLine={line} lines={shown.words.lines} onPick={setLine} />
      {/* In the bar, so picking another line moves none of them. */}
      <BottomBar>
        <div className="flex w-full flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <Textarea
            aria-label={t({
              description:
                "A field under a practice a colleague showed: what the reader says back about the line they picked.",
              message: "One thing about this line",
            })}
            className="lg:max-w-column max-h-40 min-h-12 py-3"
            maxLength={MAX_CHARACTERS}
            onChange={(event) => setText(event.target.value)}
            placeholder={t("One thing about this line")}
            rows={1}
            value={text}
          />
          <BottomBarActions>
            <EnterButton
              busy={send.isBusy}
              disabled={line === null || text.trim() === "" || isSaved}
              enter="off"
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
            </EnterButton>
          </BottomBarActions>
        </div>
      </BottomBar>
    </>
  );
}
