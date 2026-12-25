"use client";

import { type LevelTestResult } from "@zoonk/core/language/level-test/level-test-contract";
import { Button } from "@zoonk/ui/components/button";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { isValidLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { useAppLocale } from "../../_utils/locale";
import { useLanguageNameInSentence } from "../../_utils/use-language-name";
import { OnboardingDescription } from "../../onboarding/onboarding-frame";
import { TestOutcome } from "../../onboarding/test-outcome";
import {
  SkippedCaption,
  UpNextLesson,
  useResultAction,
} from "../../placement-test/placement-test-screens";
import { type TestPressed } from "../../placement-test/test-offer";
import { useSkippedLessonsSentences } from "../../plan/use-skipped-lessons-sentences";
import { useResultUndo } from "../../questions/undo-button";
import { LevelRanges, useLevelLabel } from "./level-test-parts";

export type OwnLanguage = { language: string; onSwitch: (language: string) => void };

/** Offered once the learner has seen their level, only where the app isn't in their language yet. */
function InterfaceOffer({ language, onSwitch }: OwnLanguage) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (language === locale || !isValidLocale(language)) {
    return null;
  }

  return (
    <Button
      className="self-start"
      lang={language}
      onClick={() => onSwitch(language)}
      type="button"
      variant="link"
    >
      {t("Use the app in {language}", {
        language: getLanguageNameInSentence({ targetLanguage: language, userLanguage: language }),
      })}
    </Button>
  );
}

export function LevelResult({
  failed,
  onDone,
  onRetake,
  onStartLesson,
  onTestOut,
  onUndo,
  onboarding,
  ownLanguage,
  pressed,
  rail,
  result,
  targetLanguage,
  testOutLevel,
}: {
  failed: boolean;
  onDone: () => void;
  onRetake?: () => void;
  onStartLesson: (lessonId: string) => void;
  onTestOut: (level: string) => void;
  onUndo: (changeId: string) => Promise<boolean>;
  onboarding: boolean;
  ownLanguage?: OwnLanguage;
  pressed: TestPressed;
  rail?: ReactNode;
  result: LevelTestResult | null;
  targetLanguage: string;
  testOutLevel: string | null;
}) {
  const t = useExtracted();
  const label = useLevelLabel();
  const languageName = useLanguageNameInSentence();
  const { skipped, back } = useSkippedLessonsSentences();

  const { button, pending, undone } = useResultUndo({
    changeId: result?.changeId,
    onUndo,
    quiet: true,
  });

  const lessons = result?.lessonsSkipped ?? 0;
  const skippedNow = undone ? 0 : lessons;
  const nextLesson = undone ? null : result?.nextLesson;
  const action = useResultAction({ nextLesson: onRetake ? null : nextLesson, onboarding });
  const { lessonId } = action;

  const startLevel = result?.startLevel;

  const title = startLevel ? (
    <>
      <span aria-hidden="true">{t("Start at {level}", { level: startLevel })}</span>
      <span className="sr-only">{t("Start at {level}", { level: label(startLevel) })}</span>
    </>
  ) : (
    t("Your {language} level", { language: languageName(targetLanguage) })
  );

  return (
    <TestOutcome
      busy={pressed === "main"}
      continueLabel={action.label}
      disabled={pending || pressed === "other"}
      failed={failed}
      lead={undone && <OnboardingDescription role="status">{back(lessons)}</OnboardingDescription>}
      onContinue={lessonId ? () => onStartLesson(lessonId) : onDone}
      other={button(pressed !== null)}
      rail={rail}
      title={undone ? skipped(0) : title}
    >
      {result && (
        <SkippedCaption lessons={skippedNow}>
          <LevelRanges
            ranges={result.ranges}
            startLevel={result.startLevel}
            startingSkill={undone ? undefined : result.startingSkill}
          />
        </SkippedCaption>
      )}
      {nextLesson && <UpNextLesson title={nextLesson.title} />}
      <NextTest
        onRetake={onRetake}
        onTestOut={onTestOut}
        pending={pending}
        pressed={pressed}
        testOutLevel={undone ? null : testOutLevel}
      />
      {ownLanguage && <InterfaceOffer {...ownLanguage} />}
    </TestOutcome>
  );
}

function NextTest({
  onRetake,
  onTestOut,
  pending,
  pressed,
  testOutLevel,
}: {
  onRetake?: () => void;
  onTestOut: (level: string) => void;
  pending: boolean;
  pressed: TestPressed;
  testOutLevel: string | null;
}) {
  const t = useExtracted();

  if (!onRetake && !testOutLevel) {
    return null;
  }

  return (
    <Button
      busy={pressed === "other"}
      className="self-start"
      disabled={pending || pressed !== null}
      onClick={onRetake ?? (() => testOutLevel && onTestOut(testOutLevel))}
      type="button"
      variant="link"
    >
      {testOutLevel && !onRetake
        ? t("Take a test to skip {level}", { level: testOutLevel })
        : t("Take the test again")}
    </Button>
  );
}
