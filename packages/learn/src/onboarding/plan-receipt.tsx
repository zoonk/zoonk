"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { toLanguageAimView } from "@zoonk/core/language/aims/language-aims";
import { type LevelTestRanges } from "@zoonk/core/language/level-test/level-test-contract";
import { readLevelTestRanges } from "@zoonk/core/language/level-test/level-test-ranges";
import { cn } from "@zoonk/ui/lib/utils";
import { isJsonObject } from "@zoonk/utils/json";
import { useExtracted } from "next-intl";
import { useAudienceNames } from "../_components/audience-mark";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useLevelRangeFacts } from "../language/level-test/level-test-parts";
import { useLevelTestName } from "../language/level-test/use-level-test-name";
import { readSetupLevel } from "./_utils/setup-level";
import { OnboardingRailSection } from "./onboarding-rail";
import {
  type PlayedInstrument,
  useLevelTitle,
  useOwnLevelLabels,
  usePlayedLevelLabels,
} from "./steps/level-choices";
import { useDetailRows, useLanguageRows } from "./understood/use-understood-rows";

type ReceiptFact = { id: string; label: string; note?: string; value: string };

function isAnswered({ goal, question }: { goal: GoalPathView; question: string }): boolean {
  const answered = goal.details.answered;
  return Array.isArray(answered) && answered.includes(question);
}

function useLevelText(instrument: PlayedInstrument) {
  const known = useOwnLevelLabels();
  const played = usePlayedLevelLabels(instrument);
  const ownLevels = instrument ? { ...known, ...played, advanced: played.intermediate } : known;

  return function levelText(details: GoalPathView["details"]): string | null {
    const level = readSetupLevel(details);

    if (!level) {
      return null;
    }

    return level.kind === "own" ? ownLevels[level.level] : level.text;
  };
}

function readSavedTestRanges(details: GoalPathView["details"]): LevelTestRanges | undefined {
  const test = details.levelTest;

  return isJsonObject(test) ? readLevelTestRanges(test.lastResult) : undefined;
}

function useLevelFact({
  goal,
  instrument,
  testRanges,
}: {
  goal: GoalPathView;
  instrument: PlayedInstrument;
  testRanges?: LevelTestRanges | null;
}): ReceiptFact | null {
  const t = useExtracted();
  const levelText = useLevelText(instrument);
  const levelRangeFacts = useLevelRangeFacts();
  const levelTestName = useLevelTestName();
  const title = useLevelTitle(instrument);

  if (goal.kind === "language") {
    const shown = testRanges === undefined ? readSavedTestRanges(goal.details) : testRanges;
    const ranges = levelRangeFacts(shown ?? {});

    return ranges.length > 0
      ? { id: "level", label: levelTestName(goal.targetLanguage), value: ranges.join(" · ") }
      : null;
  }

  const level = levelText(goal.details);

  return level === null
    ? null
    : {
        id: "level",
        label: instrument
          ? title
          : t({
              description:
                'Row with what the learner said they already know about their goal\'s subject, such as "I know a few things".',
              message: "What you know",
            }),
        value: level,
      };
}

function useAudienceFact(goal: GoalPathView): ReceiptFact | null {
  const t = useExtracted();
  const names = useAudienceNames();

  return goal.audience?.built === "practitioner"
    ? {
        id: "audience",
        label: t({
          description:
            'Row with whom the learner\'s lessons are written for, such as "For professionals"',
          message: "Lessons",
        }),
        value: names.practitioner,
      }
    : null;
}

function useExamDateFact() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return function examDateFact(goal: GoalPathView): ReceiptFact | null {
    if (goal.kind !== "exam" || (!goal.examDate && !isAnswered({ goal, question: "targetDate" }))) {
      return null;
    }

    return {
      id: "date",
      label: t("Exam date"),
      value: goal.examDate
        ? formatDate(goal.examDate, "row", { year: "always" })
        : t("To be confirmed"),
    };
  };
}

function useReceiptFacts({ goal, ...level }: Parameters<typeof useLevelFact>[0]): ReceiptFact[] {
  const t = useExtracted();
  const languageRows = useLanguageRows();
  const detailRows = useDetailRows();
  const examDateFact = useExamDateFact();
  const levelFact = useLevelFact({ ...level, goal });
  const audience = useAudienceFact(goal);

  const facts: (ReceiptFact | null)[] = [
    { id: "title", label: t("Goal"), value: goal.displayName },
    examDateFact(goal),
    ...languageRows({ draft: goal, regionChoices: goal.regionChoices }),
    ...detailRows(
      goal,
      null,
      goal.kind === "language"
        ? toLanguageAimView({ details: goal.details, targetLanguage: goal.targetLanguage ?? null })
        : null,
    ),
    levelFact,
    audience,
  ];

  return facts.filter((fact) => fact !== null);
}

export function PlanReceipt({
  goal,
  instrument = null,
  testRanges,
}: {
  goal: GoalPathView;
  instrument?: PlayedInstrument;
  testRanges?: LevelTestRanges | null;
}) {
  const t = useExtracted();
  const facts = useReceiptFacts({ goal, instrument, testRanges });

  return (
    <OnboardingRailSection id="onboarding-plan-so-far" title={t("Your plan so far")}>
      <dl className="grid grid-cols-[fit-content(50%)_minmax(0,1fr)] [&>div+div]:border-t">
        {facts.map((fact) => (
          <div
            className="col-span-2 grid grid-cols-subgrid items-baseline gap-3 py-2.5 text-sm"
            key={fact.id}
          >
            <dt className="text-muted-foreground text-compact">{fact.label}</dt>
            <dd className="flex min-w-0 flex-col gap-0.5">
              <span
                className={cn(
                  "wrap-break-word",
                  fact.id === "date" && goal.examDate && "font-mono tabular-nums",
                )}
              >
                {fact.value}
              </span>
              {fact.note && (
                <span className="text-muted-foreground text-xs wrap-break-word">{fact.note}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </OnboardingRailSection>
  );
}
