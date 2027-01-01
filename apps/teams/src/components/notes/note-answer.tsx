"use client";

import { useChange } from "@/components/use-change";
import { answerNoteAction } from "@/lib/actions/note-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getCoursePath } from "@/lib/training-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { AnswerBox } from "./answer-box";

export function NoteAnswer({
  company,
  from,
  noteId,
  trainingId,
}: {
  company: string;
  from: string | null;
  noteId: string;
  /** The course it was said about, where the next one waits. */
  trainingId: string | null;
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
          onReady: () =>
            router.push(
              trainingId
                ? getCoursePath({ company, trainingId })
                : getCompanyPath(company, "/courses"),
            ),
          refusals: { answered: t("Somebody answered it already.") },
        })
      }
    />
  );
}
