"use client";

import { tickWorkAction } from "@/components/today/today-actions";
import { useChange } from "@/components/use-change";
import { answerForNewPersonAction, answerForWhoTheyLeadAction } from "@/lib/actions/path-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

/** Whose press it is: the new person's own, whoever the row asks, or whoever leads them. */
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

/** Says something is done: a round mark to fill, or a button with its word when it's the one thing to do now. */
export function RoundTick({
  by,
  company,
  title,
  withWord = false,
  workId,
}: {
  by: Presses;
  company: string;
  title: string;
  withWord?: boolean;
  workId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const press = () => change(() => tick(company, { by, workId }));

  const label = t({
    description: "[button] Says something on a list is done. {title} is that thing.",
    message: "Done: {title}",
    values: { title },
  });

  if (withWord) {
    return (
      <Button aria-label={label} busy={pending} onClick={press} size="sm">
        {t("Done")}
      </Button>
    );
  }

  return (
    <Button
      aria-label={label}
      busy={pending}
      edge="end"
      onClick={press}
      size="icon-sm"
      variant="ghost"
    >
      <span
        aria-hidden="true"
        className="ring-input size-5 -translate-x-0.5 rounded-full ring-[1.5px] forced-color-adjust-none ring-inset"
      />
    </Button>
  );
}

/** What only a person answers of somebody. "Not yet" asks again in a week and is kept nowhere. */
export function SayButtons({
  by,
  company,
  workId,
}: {
  by: Exclude<Presses, "theirs">;
  company: string;
  workId: string;
}) {
  const t = useExtracted();
  const no = useChange();
  const yes = useChange();
  const act = by === "asked" ? answerForNewPersonAction : answerForWhoTheyLeadAction;

  return (
    <span className="flex shrink-0 items-center gap-2 self-center">
      <Button
        busy={no.pending}
        disabled={yes.pending}
        onClick={() => no.change(() => act(company, { answer: "notYet", workId }))}
        size="sm"
        variant="outline"
      >
        {t({
          description:
            "[button] Answers whether a new person is ready for something. It's asked again a week later.",
          message: "Not yet",
        })}
      </Button>
      <Button
        busy={yes.pending}
        disabled={no.pending}
        onClick={() => yes.change(() => act(company, { answer: "yes", workId }))}
        size="sm"
      >
        {t("Yes")}
      </Button>
    </span>
  );
}
