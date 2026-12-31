"use client";

import { TickCircle } from "@/components/tick-circle";
import { tickWorkAction } from "@/components/today/today-actions";
import { useChange } from "@/components/use-change";
import { answerForNewPersonAction, answerForWhoTheyLeadAction } from "@/lib/actions/path-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

export type Presses = "asked" | "leads" | "theirs";

function tick(company: string, { by, workId }: { by: Presses; workId: string }) {
  if (by === "theirs") {
    return tickWorkAction({ company, workId });
  }

  const input = { answer: "yes", workId } as const;

  return by === "asked"
    ? answerForNewPersonAction(company, input)
    : answerForWhoTheyLeadAction(company, input);
}

export function RoundTick({
  by,
  company,
  title,
  workId,
}: {
  by: Presses;
  company: string;
  title: string;
  workId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const press = () => change(() => tick(company, { by, workId }));

  const label = t({
    description: "A button. Says something on a list is done. {title} is that thing.",
    message: "Mark “{title}” as done",
    values: { title },
  });

  return (
    <Button
      aria-label={label}
      busy={pending}
      edge="end"
      onClick={press}
      size="icon-sm"
      variant="ghost"
    >
      <TickCircle />
    </Button>
  );
}

/** It asks again in a week and is kept nowhere, so it's gone until the question's day. */
export function NotYetButton(
  button: Omit<React.ComponentProps<typeof Button>, "children" | "variant">,
) {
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

export function SayButtons({
  by,
  company,
  isAhead,
  workId,
}: {
  by: Exclude<Presses, "theirs">;
  company: string;
  isAhead: boolean;
  workId: string;
}) {
  const t = useExtracted();
  const no = useChange();
  const yes = useChange();
  const act = by === "asked" ? answerForNewPersonAction : answerForWhoTheyLeadAction;

  return (
    <span className="flex shrink-0 items-center gap-2 self-center">
      {!isAhead && (
        <NotYetButton
          busy={no.pending}
          disabled={yes.pending}
          onClick={() => no.change(() => act(company, { answer: "notYet", workId }))}
          size="sm"
        />
      )}
      <Button
        busy={yes.pending}
        disabled={no.pending}
        onClick={() => yes.change(() => act(company, { answer: "yes", workId }))}
        size="sm"
      >
        {t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })}
      </Button>
    </span>
  );
}
