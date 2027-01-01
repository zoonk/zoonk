"use client";

import { useChange } from "@/components/use-change";
import { answerForNewPersonAction, answerForWhoTheyLeadAction } from "@/lib/actions/path-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type OpenStop } from "./their-stops";

/** It asks again in a week and is kept nowhere, so it's gone until the question's day. */
function NotYetButton(button: Omit<React.ComponentProps<typeof Button>, "children" | "variant">) {
  const t = useExtracted();

  return (
    <Button variant="outline" {...button}>
      {t({
        description:
          "[goal-status] A button. Answers whether a new person is ready for something. It's asked again a week later.",
        id: "notYet",
        message: "Not yet",
      })}
    </Button>
  );
}

export function AnswerStop({
  company,
  onDone,
  stop: {
    by,
    item: { dueOn, kind, workId },
  },
  today,
}: {
  company: string;
  onDone?: () => void;
  stop: OpenStop;
  today: Date;
}) {
  const t = useExtracted();
  const no = useChange();
  const yes = useChange();
  const act = by === "asked" ? answerForNewPersonAction : answerForWhoTheyLeadAction;
  const isAhead = dueOn !== null && dueOn > today;

  return (
    <>
      {kind === "say" && !isAhead && (
        <NotYetButton
          busy={no.pending}
          disabled={yes.pending}
          onClick={() =>
            no.change(() => act(company, { answer: "notYet", workId }), { onReady: onDone })
          }
          size="lg"
        />
      )}
      <Button
        busy={yes.pending}
        disabled={no.pending}
        onClick={() =>
          yes.change(() => act(company, { answer: "yes", workId }), { onReady: onDone })
        }
        size="lg"
      >
        {kind === "say"
          ? t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })
          : t({
              description: "[completion-status] A button: something on a list is done.",
              id: "studyItemDone",
              message: "Done",
            })}
      </Button>
    </>
  );
}
