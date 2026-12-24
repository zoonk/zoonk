"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Label } from "@zoonk/ui/components/label";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_ANSWER = 1000;

/** Writes back to whoever asked or told them something, name or no name. */
export function AnswerBox({
  busy,
  children,
  from,
  onSend,
}: {
  busy: boolean;
  /** What the page still shows under the field, since the bar ends it. */
  children?: React.ReactNode;
  from: string | null;
  onSend: (answer: string) => void;
}) {
  const t = useExtracted();
  const id = useId();
  const [answer, setAnswer] = useState("");

  return (
    <>
      <div className="max-w-column flex flex-col gap-2">
        <Label htmlFor={id}>
          {from
            ? t({
                description: "Label of the answer to a colleague. {name} is who gets it.",
                message: "Answer {name}",
                values: { name: from },
              })
            : t({
                description:
                  "[lesson-answer] Label of a field: what somebody answers to a question.",
                id: "answerHint",
                message: "Answer",
              })}
        </Label>
        <Textarea
          className="min-h-28"
          id={id}
          maxLength={MAX_ANSWER}
          onChange={(event) => setAnswer(event.target.value)}
          value={answer}
        />
      </div>
      {children}
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={busy}
            disabled={answer.trim() === ""}
            enter="off"
            onClick={() => onSend(answer.trim())}
          >
            {t({ description: "Sends what somebody wrote.", message: "Send" })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
