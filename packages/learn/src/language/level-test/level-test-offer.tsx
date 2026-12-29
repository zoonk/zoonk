"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { useFormatDuration } from "../../_utils/time-format";
import { useLanguageNameInSentence } from "../../_utils/use-language-name";
import { BuddySays } from "../../onboarding/buddy-says";
import {
  OnboardingActions,
  OnboardingColumn,
  OnboardingHeading,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  OnboardingTitle,
} from "../../onboarding/onboarding-frame";
import { useTestOfferTexts } from "../../placement-test/placement-test-offers";
import { TestOffer, type TestOfferCard } from "../../placement-test/test-offer";
import { type TestAnalytics, type TestRowId } from "../../placement-test/use-test-analytics";
import { type LevelTestOffer } from "./level-test-phase";
import { type useLanguagePlanTest } from "./use-language-plan-test";
import { useLevelTestName } from "./use-level-test-name";

type OfferChoice = "firstLesson" | "levelTest" | "testOut";

/**
 * Personalize's offer of the level test, a screen of its own: how long it takes and how many
 * questions, started or skipped. Skipping starts at the beginning.
 */
function OnboardingLevelTestOffer({
  offer,
  onShown,
  targetLanguage,
  test,
}: {
  offer: LevelTestOffer;
  onShown: () => void;
  targetLanguage: string;
  test: ReturnType<typeof useLanguagePlanTest>;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const languageName = useLanguageNameInSentence();
  const levelTestName = useLevelTestName();
  const reportShown = useEffectEvent(onShown);

  useEffect(() => {
    reportShown();
  }, []);

  return (
    <OnboardingColumn
      bar={
        <OnboardingActions failed={test.failed}>
          <OnboardingSecondaryButton
            disabled={test.pressed !== null}
            onClick={() => test.onLeave("main")}
          >
            {t("Skip")}
          </OnboardingSecondaryButton>
          <OnboardingPrimaryButton busy={test.pressed !== null} onClick={() => test.onStart()}>
            {t("Start test")}
          </OnboardingPrimaryButton>
        </OnboardingActions>
      }
    >
      <OnboardingHeading>
        <OnboardingTitle>
          {t("Already know some {language}?", { language: languageName(targetLanguage) })}
        </OnboardingTitle>
        <BuddySays>{t("A short test finds the lessons you can skip.")}</BuddySays>
      </OnboardingHeading>

      <p className="flex flex-col gap-1">
        <BigQuantity className="text-7xl leading-none">
          {formatDuration(offer.estimatedMinutes)}
        </BigQuantity>
        <span className="text-muted-foreground text-base">
          {t("{test} · Up to {count, plural, one {# question} other {# questions}}", {
            count: offer.total,
            test: levelTestName(targetLanguage),
          })}
        </span>
      </p>
    </OnboardingColumn>
  );
}

/** All stages offers the test alone or beside a test-out. */
export function LevelTestOfferStep({
  analytics,
  offer,
  onStartTestOut,
  onboarding,
  targetLanguage,
  test,
  testOutFirst,
  testOutLevel,
}: {
  analytics: TestAnalytics;
  offer: LevelTestOffer;
  onStartTestOut: (level: string) => void;
  onboarding: boolean;
  targetLanguage: string;
  test: ReturnType<typeof useLanguagePlanTest>;
  testOutFirst: boolean;
  testOutLevel: string | null;
}) {
  const t = useExtracted();
  const texts = useTestOfferTexts();
  const levelTestName = useLevelTestName();
  const { failed, pressed } = test;

  const shown = (rows: readonly TestRowId[], preselected: TestRowId = "quick") =>
    analytics.offered({ preselected, questions: offer.total, rows });

  const levelTest = texts.test({
    label: levelTestName(targetLanguage),
    minutes: offer.estimatedMinutes,
    questions: offer.total,
    value: "levelTest",
  });

  if (onboarding) {
    return (
      <OnboardingLevelTestOffer
        offer={offer}
        onShown={() => shown(["quick"])}
        targetLanguage={targetLanguage}
        test={test}
      />
    );
  }

  const testOut: TestOfferCard<OfferChoice>[] = testOutLevel
    ? [
        {
          label: t({
            description: "A short test of one language level, such as “Test out of B2”.",
            message: "Test out of {level}",
            values: { level: testOutLevel },
          }),
          line: t("Skip {level} if you already know it", { level: testOutLevel }),
          mark: "test",
          value: "testOut",
        },
      ]
    : [];

  return (
    <TestOffer<OfferChoice>
      cards={[levelTest, ...testOut]}
      description={texts.lessonsLine}
      failed={failed}
      initial={testOutLevel && testOutFirst ? "testOut" : "levelTest"}
      onShown={() =>
        testOutLevel
          ? shown(["quick", "test_out"], testOutFirst ? "test_out" : "quick")
          : shown(["quick"])
      }
      onStart={(choice) =>
        choice === "testOut" && testOutLevel ? onStartTestOut(testOutLevel) : test.onStart()
      }
      other={{
        label: t("Not now"),
        onPress: () => {
          analytics.notNow({ questions: offer.total });
          test.onLeave("other");
        },
      }}
      pressed={pressed}
      title={texts.skipTitle}
    />
  );
}
