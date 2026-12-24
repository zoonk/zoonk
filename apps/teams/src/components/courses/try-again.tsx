"use client";

import { useChange } from "@/components/use-change";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useCourseRefusals } from "./use-refusals";

export function TryAgain({
  ask,
  size,
}: Pick<React.ComponentProps<typeof EnterButton>, "size"> & {
  ask: () => Promise<TeamsAnswer<unknown>>;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return (
    <EnterButton busy={pending} onClick={() => change(ask, { refusals })} size={size}>
      {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
    </EnterButton>
  );
}
