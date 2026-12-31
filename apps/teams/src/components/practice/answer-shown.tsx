"use client";

import { useCompany } from "@/components/app/company-context";
import { type seeShownPractice } from "@zoonk/core/practice/shown-to-me";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { MessageField } from "./message-field";
import { answerShownAction } from "./practice-actions";
import { SaidBack } from "./said-back";
import { ShownWords } from "./shown-words";
import { usePracticeAction } from "./use-practice-action";

/** Reading one and saying something back about a line of it, as simple as a message. */
export function AnswerShown({
  company,
  shown: { answer, answerLine, id, words },
}: {
  company: string;
  shown: z.output<typeof seeShownPractice.output>;
}) {
  const t = useExtracted();
  const send = usePracticeAction();
  const me = useCompany();
  const theirs = words.lines.findIndex(({ side }) => side === "person");
  // One is picked from the start, so it shows that lines can be.
  const [line, setLine] = useState(answerLine ?? (theirs === -1 ? null : theirs));

  const by = me && {
    id: me.current.personId,
    look: {
      drawnFace: me.current.drawnFace,
      photo: me.current.drawnFace ? null : me.account.image,
    },
    name: me.current.personName,
  };

  return (
    <>
      <ShownWords
        answer={answer && by && line === answerLine && <SaidBack by={by} words={answer} />}
        answerLine={line}
        onPick={setLine}
        words={words}
      />
      <BottomBar>
        <MessageField
          canSend={line !== null}
          isFocused={false}
          isWaiting={send.isBusy}
          label={t({
            description:
              "A field under a practice a colleague showed: what the reader says back about the line they picked.",
            message: "One thing about this line",
          })}
          onSend={(text) =>
            line !== null &&
            send.run(() => answerShownAction({ answer: text, company, line, shownId: id }))
          }
        />
      </BottomBar>
    </>
  );
}
