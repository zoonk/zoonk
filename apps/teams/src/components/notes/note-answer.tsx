"use client";

import { useChange } from "@/components/use-change";
import { answerNoteAction } from "@/lib/actions/note-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Label } from "@zoonk/ui/components/label";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_ANSWER = 1000;

/** What goes back to whoever wrote it, name or no name. */
export function NoteAnswer({
  company,
  from,
  noteId,
}: {
  company: string;
  from: string | null;
  noteId: string;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const [answer, setAnswer] = useState("");

  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>
          {from
            ? t({
                description: "Label of the answer to a colleague. {name} is who gets it.",
                message: "Answer {name}",
                values: { name: from },
              })
            : t("Answer")}
        </Label>
        <Textarea
          className="min-h-28"
          id={id}
          maxLength={MAX_ANSWER}
          onChange={(event) => setAnswer(event.target.value)}
          placeholder={t({
            description: "An example of what to answer somebody who says a course is wrong.",
            message: "You’re right, I changed the lesson.",
          })}
          value={answer}
        />
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            disabled={answer.trim() === ""}
            enter="off"
            onClick={() =>
              change(() => answerNoteAction(company, { answer: answer.trim(), noteId }), {
                onReady: () => router.push(getCompanyPath(company, "/courses")),
                refusals: { answered: t("Somebody answered it already.") },
              })
            }
          >
            {t({ description: "Sends what somebody wrote.", message: "Send" })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
