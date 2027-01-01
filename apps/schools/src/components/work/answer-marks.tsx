"use client";

import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, MailIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Mark = { className: string; count: number; icon: typeof CheckIcon; label: string };

/** Each answer is one mark, so the row is as long as what they did. How many of each is for a screen reader. */
export function AnswerMarks({ finished: { right, waiting, wrong } }: { finished: FinishedLesson }) {
  const t = useExtracted();

  const marks: Mark[] = [
    {
      className: "bg-success text-background",
      count: right,
      icon: CheckIcon,
      label: t("{count, plural, one {# right answer} other {# right answers}}", { count: right }),
    },
    {
      className: "bg-warning text-background",
      count: wrong,
      icon: RotateCcwIcon,
      label: t("{count, plural, one {# to see again} other {# to see again}}", { count: wrong }),
    },
    {
      className: "bg-foreground text-background",
      count: waiting,
      icon: MailIcon,
      label: t("{count, plural, one {# for your teacher} other {# for your teacher}}", {
        count: waiting,
      }),
    },
  ].filter((mark) => mark.count > 0);

  return (
    <ul className="flex flex-wrap justify-center gap-1.5">
      {marks.map(({ className, count, icon: Icon, label }) => (
        <li className="contents" key={label}>
          <span className="sr-only">{label}</span>
          {Array.from({ length: count }, (_, index) => (
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 items-center justify-center rounded-full forced-color-adjust-none",
                className,
              )}
              key={index}
            >
              <Icon className="size-4 stroke-[2.5]" />
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}
