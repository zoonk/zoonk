"use client";

import { useChange } from "@/components/use-change";
import { answerNoteAction } from "@/lib/actions/note-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { AnswerBox } from "./answer-box";

/** What goes back to whoever said a lesson is wrong. */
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
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    <AnswerBox
      busy={pending}
      from={from}
      onSend={(answer) =>
        change(() => answerNoteAction(company, { answer, noteId }), {
          onReady: () => router.push(getCompanyPath(company, "/courses")),
          refusals: { answered: t("Somebody answered it already.") },
        })
      }
    />
  );
}
