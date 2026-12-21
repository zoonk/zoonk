"use client";

import {
  BookOpenIcon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  ZapIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { PageSectionTitle } from "../../_components/page";
import { useFormatDuration } from "../../_utils/time-format";

type Example = { icon: LucideIcon; minutes?: number; quick?: boolean; words: string };

/** How long a quick explanation takes to read: the example says so, like the goal it starts. */
const EXPLANATION_MINUTES = 5;

function useExamples(): Example[] {
  const t = useExtracted();

  return [
    {
      icon: GraduationCapIcon,
      words: t({
        description:
          "An example goal on the start page. Each language names the main exam its own students take, not the SAT: in Brazilian Portuguese “Passar no Enem”.",
        message: "Get ready for the SAT",
      }),
    },
    {
      icon: LanguagesIcon,
      words: t({
        description:
          "An example goal on the start page: a language for a reason. Outside English, the language is English: in Brazilian Portuguese “Falar inglês em uma entrevista de emprego”.",
        message: "Speak Spanish for a job interview",
      }),
    },
    {
      icon: BookOpenIcon,
      words: t({
        description: "An example goal on the start page: a subject.",
        message: "Understand quantum physics",
      }),
    },
    {
      icon: ZapIcon,
      minutes: EXPLANATION_MINUTES,
      quick: true,
      words: t({
        description: "An example on the start page: one question, explained in a few minutes.",
        message: "How does inflation work?",
      }),
    },
  ];
}

/** Four goals to start from, one of each kind: a tap sends its words as the goal. */
export function GoalExamples({
  disabled,
  onPick,
}: {
  disabled?: boolean;
  onPick: (words: string) => void;
}) {
  const t = useExtracted();
  const titleId = useId();
  const formatDuration = useFormatDuration();

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-1" data-slot="goal-examples">
      <PageSectionTitle id={titleId}>{t("Examples")}</PageSectionTitle>
      <ListGroup>
        {useExamples().map(({ icon: Icon, minutes, quick, words }) => (
          <ListRowButton disabled={disabled} key={words} onClick={() => onPick(words)}>
            <ListRowIcon className={quick ? "text-warning-text" : undefined}>
              <Icon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle className="text-base">{words}</ListRowTitle>
            </ListRowContent>
            {minutes && (
              <ListRowTrailing className="text-muted-foreground font-mono text-xs tabular-nums">
                {formatDuration(minutes)}
              </ListRowTrailing>
            )}
          </ListRowButton>
        ))}
      </ListGroup>
    </section>
  );
}
