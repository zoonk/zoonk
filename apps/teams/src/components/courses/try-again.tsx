"use client";

import { useChange } from "@/components/use-change";
import { checkCourseAction } from "@/lib/actions/training-actions";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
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

export function TryAgain(props: Omit<AskProps, "children">) {
  const t = useExtracted();

  return (
    <AskButton {...props}>
      {t({ description: "Writes again what couldn't be written.", message: "Try again" })}
    </AskButton>
  );
}

export function CheckCourse({ company, trainingId }: { company: string; trainingId: string }) {
  const t = useExtracted();

  return (
    <AskButton ask={() => checkCourseAction(company, { trainingId })}>
      {t({
        description:
          "A button. Compares a course with the documents and rules a company gave for it, since nobody could before.",
        message: "Check it",
      })}
    </AskButton>
  );
}
