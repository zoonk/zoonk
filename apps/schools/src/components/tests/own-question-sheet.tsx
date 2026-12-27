"use client";

import { changeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { OwnQuestionForm, type QuestionDraft, toOwnQuestion } from "./own-question-form";
import { useTestReasons } from "./use-test-reasons";

/** One question to read and mend before it goes in, the teacher's or a model's. */
export function OwnQuestionSheet({
  assignmentId,
  draft: first,
  onClose,
  skillId,
}: {
  assignmentId: string;
  draft: QuestionDraft;
  onClose: () => void;
  skillId: string | null;
}) {
  const t = useExtracted();
  const why = useTestReasons();
  const { change, pending } = useChange(why);
  const [draft, setDraft] = useState(first);
  const question = toOwnQuestion(draft);

  return (
    <FormSheet
      action={t("Add to the test")}
      busy={pending}
      canSave={question !== null}
      onClose={onClose}
      onSubmit={() =>
        question &&
        change(
          () => changeTestAction({ assignmentId, change: { kind: "own", question, skillId } }),
          { onDone: onClose },
        )
      }
      title={t({
        description: "A question a teacher wrote for a test.",
        message: "Your own question",
      })}
    >
      <OwnQuestionForm draft={draft} onChange={setDraft} />
    </FormSheet>
  );
}
