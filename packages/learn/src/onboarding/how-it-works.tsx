"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
import { FreeStartNote } from "./free-start-note";
import { OnboardingRailSection } from "./onboarding-rail";

/**
 * The way to a first lesson as the learner's own progress: steps they did are checked and the one
 * they're on stands out, so the aside says where they are, not only how it works.
 */
export function OnboardingHowItWorks({
  done = 0,
  hasAccount,
}: {
  /** How many steps the learner has done: 1 once their goal is read. */
  done?: number;
  hasAccount: boolean;
}) {
  const t = useExtracted();

  const steps = [
    t("Say what you want to achieve"),
    t("Play your first lesson"),
    t("Follow your plan, a few lessons at a time"),
  ];

  return (
    <OnboardingRailSection id="onboarding-how-it-works" title={t("How it works")}>
      <ListGroup as="ol">
        {steps.map((step, index) => (
          <li
            aria-current={index === done ? "step" : undefined}
            className={cn(
              "flex min-h-11 items-start gap-3 py-2.5 text-sm",
              index < done && "text-muted-foreground",
              index === done && "font-medium",
            )}
            key={step}
          >
            <span
              aria-hidden="true"
              className="text-faint flex h-5 w-4 shrink-0 items-center font-mono text-xs tabular-nums"
              data-slot="list-row-lead"
            >
              {index < done ? <DoneMark className="-ms-0.5" /> : index + 1}
            </span>
            <span className="min-w-0 flex-1" data-slot="list-row-title">
              {index < done && <span className="sr-only">{t("Done:")} </span>}
              {step}
            </span>
          </li>
        ))}
      </ListGroup>

      {!hasAccount && <FreeStartNote />}
    </OnboardingRailSection>
  );
}
