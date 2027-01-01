"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { usePlacedQuestionOption } from "@zoonk/learn/_components/question-option";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { ArrowRightIcon, CheckIcon } from "lucide-react";

const MARKS = { check: CheckIcon, next: ArrowRightIcon } as const;

/** The one button of a screen for a child who doesn't read yet: a mark, whose name is for a screen reader. */
export function HeardButton({
  label,
  mark,
  ...props
}: Omit<React.ComponentProps<typeof EnterButton>, "children"> & {
  label: string;
  mark: keyof typeof MARKS;
}) {
  const Icon = MARKS[mark];

  return (
    <EnterButton {...props} aria-label={label}>
      <Icon
        aria-hidden="true"
        className="-my-1 size-7 rtl:data-[mark=next]:rotate-180"
        data-mark={mark}
        strokeWidth={2.5}
      />
    </EnterButton>
  );
}

/** For whoever can't listen now, whose questions then show their words. */
export function HeardMenu() {
  const option = usePlacedQuestionOption();
  return option && <TaskHeaderMenu>{option}</TaskHeaderMenu>;
}
