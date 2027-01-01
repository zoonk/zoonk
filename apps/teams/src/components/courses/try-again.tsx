"use client";

import { useChange } from "@/components/use-change";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useCourseRefusals } from "./use-refusals";

type AskProps = Pick<React.ComponentProps<typeof EnterButton>, "children" | "size"> & {
  ask: () => Promise<TeamsAnswer<unknown>>;
};

function AskButton({ ask, ...props }: AskProps) {
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();
  return <EnterButton {...props} busy={pending} onClick={() => change(ask, { refusals })} />;
}

/** Beside a title, where the page's one filled button may be another. */
export function TryAgainBeside({ ask }: Pick<AskProps, "ask">) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return (
    <Button busy={pending} onClick={() => change(ask, { refusals })} size="sm" variant="outline">
      {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
    </Button>
  );
}

export function TryAgain(props: Omit<AskProps, "children">) {
  const t = useExtracted();

  return (
    <AskButton {...props}>
      {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
    </AskButton>
  );
}
