"use client";

import { NotYetButton } from "@/components/path/round-tick";
import { useChange } from "@/components/use-change";
import { answerForNewPersonAction, answerForWhoTheyLeadAction } from "@/lib/actions/path-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type OpenStop } from "./their-stops";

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
