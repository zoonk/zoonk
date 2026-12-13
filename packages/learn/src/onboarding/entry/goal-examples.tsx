"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { MapIcon, ZapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { PageSectionTitle } from "../../_components/page";
import { useFormatDuration } from "../../_utils/time-format";
import { QUICK_EXPLANATION_MINUTES } from "../../explain/quick-explanation-label";
import { useLocalExamGoal, useLocalGoalExample } from "./use-local-goal-example";

/** A plan to follow, or a quick explanation read in one go. */
type GoalExample = { kind: "explain" | "plan"; label: string };

/** The one set of example goals, a learner's own exam and language first. */
export function useGoalExamples(): GoalExample[] {
  const t = useExtracted();
  const { language } = useLocalGoalExample();
  const exam = useLocalExamGoal();

  return [
    { kind: "plan", label: exam },
    { kind: "plan", label: t("Speak {language} for a job interview", { language }) },
    { kind: "plan", label: t("Understand quantum physics") },
    { kind: "plan", label: t("Learn music from scratch") },
    { kind: "explain", label: t("How does inflation work?") },
  ];
}

export function GoalExamples({
  className,
  disabled = false,
  onPick,
}: {
  className?: string;
  disabled?: boolean;
  onPick: (goal: string) => void;
}) {
  const t = useExtracted();
  const examples = useGoalExamples();
  const formatDuration = useFormatDuration();
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={cn("flex flex-col gap-1", className)}>
      <PageSectionTitle id={titleId}>{t("Examples")}</PageSectionTitle>

      <ListGroup>
        {examples.map((example) => (
          <ListRowButton
            disabled={disabled}
            key={example.label}
            onClick={() => onPick(example.label)}
          >
            {example.kind === "explain" ? (
              <ListRowIcon className="text-energy">
                <ZapIcon />
              </ListRowIcon>
            ) : (
              <ListRowIcon>
                <MapIcon />
              </ListRowIcon>
            )}
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle>{example.label}</ListRowTitle>
              </ListRowContent>
              {example.kind === "explain" && (
                <ListRowTrailing>
                  <span className="sr-only">{t("Quick explanation")}</span>
                  {formatDuration(QUICK_EXPLANATION_MINUTES)}
                </ListRowTrailing>
              )}
            </ListRowBody>
          </ListRowButton>
        ))}
      </ListGroup>
    </section>
  );
}
