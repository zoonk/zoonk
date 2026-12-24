"use client";

import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import {
  answerQuestionAction,
  askColleagueAction,
  findColleaguesAction,
} from "@/lib/actions/training-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type SeenTraining } from "./course-draft";
import { useCourseRefusals } from "./use-refusals";

const MAX_ANSWER = 400;

/** One thing the documents don't say and only somebody there knows, answered here or by whoever knows. */
export function CourseQuestion({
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
  const { change, pending } = useChange();
  const [opened, setOpened] = useState<"colleague" | "words" | null>(null);
  const close = () => setOpened(null);

  const answer = (words: string) =>
    change(() => answerQuestionAction(company, { answer: words, questionId, trainingId }), {
      refusals,
    });

  return (
    <ListRow>
      <ListRowIcon className="mt-4 self-start">
        <CircleAlertIcon className="text-warning" />
      </ListRowIcon>
      <ListRowContent className="gap-3 py-3">
        <ListRowTitle className="text-base">{question}</ListRowTitle>
        {asked && (
          <ListRowDescription>
            {t({
              description: "Under a question a colleague was asked and hasn't answered.",
              message: "Waiting for {name}",
              values: { name: asked },
            })}
          </ListRowDescription>
        )}
        <span aria-label={question} className="flex flex-wrap gap-2" role="group">
          {choices.map((choice) => (
            <Button
              className="min-h-control h-auto whitespace-normal"
              disabled={pending}
              key={choice}
              onClick={() => answer(choice)}
              variant="outline"
            >
              {choice}
            </Button>
          ))}
          <Button
            className="min-h-control"
            disabled={pending}
            onClick={() => setOpened("words")}
            variant="outline"
          >
            {t({
              description: "Answers a question in somebody's own words, in place of the choices.",
              message: "Something else",
            })}
          </Button>
          <Button
            className="min-h-control"
            disabled={pending}
            onClick={() => setOpened("colleague")}
            variant="outline"
          >
            {asked ? t("Ask somebody else") : t("Ask a colleague")}
          </Button>
        </span>
      </ListRowContent>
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
          onSave={async (words) => {
            const saved = await answerQuestionAction(company, {
              answer: words,
              questionId,
              trainingId,
            });

            return saved.status === "ready";
          }}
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
    </ListRow>
  );
}
