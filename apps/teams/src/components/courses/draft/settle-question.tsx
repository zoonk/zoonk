"use client";

import { SettleCard } from "@/components/look/settle-card";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import {
  answerQuestionAction,
  askColleagueAction,
  findColleaguesAction,
} from "@/lib/actions/training-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "../seen-training";
import { useCourseRefusals } from "../use-refusals";

const MAX_ANSWER = 400;

/** What only somebody there knows, asked with its likely answers. */
export function SettleQuestion({
  company,
  question: { asked, choices, id: questionId, question },
  trainingId,
}: {
  company: string;
  question: SeenTraining["questions"][number];
  trainingId: string;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending, save } = useChange();
  const [opened, setOpened] = useState<"colleague" | "words" | null>(null);
  const close = () => setOpened(null);

  const answerWith = (answer: string) =>
    answerQuestionAction(company, { answer, questionId, trainingId });

  return (
    <SettleCard
      asks
      line={
        asked &&
        t({
          description: "Under a question a colleague was asked and hasn't answered.",
          message: "Waiting for {name}",
          values: { name: asked },
        })
      }
      title={question}
    >
      {choices.map((choice) => (
        <Button
          className="min-h-control h-auto whitespace-normal"
          disabled={pending}
          key={choice}
          onClick={() => change(() => answerWith(choice), { refusals })}
          size="lg"
          variant="outline"
        >
          {choice}
        </Button>
      ))}
      <Button disabled={pending} onClick={() => setOpened("words")} size="lg" variant="outline">
        {t({
          description: "Answers a question in somebody's own words, in place of the choices.",
          message: "Something else",
        })}
      </Button>
      <Button disabled={pending} onClick={() => setOpened("colleague")} size="lg" variant="ghost">
        {asked ? t("Ask somebody else") : t("Ask a colleague")}
      </Button>
      {opened === "words" && (
        <EditTextDialog
          label={t({
            description: "[lesson-answer] Label of a field: what somebody answers to a question.",
            id: "answerHint",
            message: "Answer",
          })}
          maxLength={MAX_ANSWER}
          multiline
          onClose={close}
          onSave={(words) => save(() => answerWith(words), { refusals })}
          title={question}
          value=""
        />
      )}
      {opened === "colleague" && (
        <PersonPicker
          busy={pending}
          company={company}
          find={findColleaguesAction}
          onClose={close}
          onPick={({ id: personId }) =>
            change(() => askColleagueAction(company, { personId, questionId, trainingId }), {
              onReady: close,
              refusals,
            })
          }
          title={question}
        />
      )}
    </SettleCard>
  );
}
