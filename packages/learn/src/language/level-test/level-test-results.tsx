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
  const { skipped } = useSkippedLessonsSentences();
  const { button, pending, undone } = useResultUndo({ changeId: result?.changeId, onUndo });
  const skippedNow = undone ? 0 : (result?.lessonsSkipped ?? 0);
  const nextLesson = undone ? null : result?.nextLesson;
  const action = useResultAction({ nextLesson: onRetake ? null : nextLesson, onboarding });
  const { lessonId } = action;

  const title = result?.startLevel
    ? t("Start at {level}", { level: label(result.startLevel) })
    : t("Your {language} level", { language: languageName(targetLanguage) });

  return (
    <TestOutcome
      busy={pressed === "main"}
      continueLabel={action.label}
      disabled={pending || pressed === "other"}
      failed={failed}
      lead={<LevelResultLead result={result} undone={undone} />}
      onContinue={lessonId ? () => onStartLesson(lessonId) : onDone}
      other={button(pressed !== null)}
      rail={rail}
      title={undone ? skipped(0) : title}
    >
      {result && (
        <SkippedCaption lessons={skippedNow}>
          <LevelRanges ranges={result.ranges} />
        </SkippedCaption>
      )}
      {nextLesson && <UpNextLesson title={nextLesson.title} />}
      {onRetake && (
        <Button
          className="self-start"
          disabled={pending || pressed !== null}
          onClick={onRetake}
          type="button"
          variant="link"
        >
          {t("Take the test again")}
        </Button>
      )}
      {testOutLevel && (
        <Button
          busy={pressed === "other"}
          className="self-start"
          disabled={pending || pressed === "main"}
          onClick={() => onTestOut(testOutLevel)}
          type="button"
          variant="link"
        >
          {t("Take a test to skip {level}", { level: testOutLevel })}
        </Button>
      )}
      {ownLanguage && <InterfaceOffer {...ownLanguage} />}
    </TestOutcome>
  );
}

function LevelResultLead({ result, undone }: { result: LevelTestResult | null; undone: boolean }) {
  const { back } = useSkippedLessonsSentences();
  const t = useExtracted();

  const sentence = () => {
    if (undone) {
      return back(result?.lessonsSkipped ?? 0);
    }

    if (result?.ranges.reading && !result.ranges.listening) {
      return t(
        "Only reading was tested. If you chose a level, you won’t start above it without a listening test.",
      );
    }

    if (result?.startingSkill === "reading") {
      return t("Your reading answers set the starting level.");
    }

    if (result?.startingSkill === "listening") {
      return t("Your listening answers set the starting level.");
    }

    return t("Your lessons keep adjusting as you answer.");
  };

  return <OnboardingDescription role="status">{sentence()}</OnboardingDescription>;
}
