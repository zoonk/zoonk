"use client";

import { type InstrumentChoice } from "@zoonk/core/goals/instrument-choice-contract";
import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useAppLocale } from "../../_utils/locale";
import { type OnboardingActions } from "../onboarding-actions";
import { getExplanationGoalInput } from "./understanding-start";

export function useDraftGoals(actions: OnboardingActions) {
  const t = useExtracted();
  const locale = useAppLocale();

  const createExplanation = ({
    draft,
    question,
  }: {
    draft: OnboardingDraftView;
    question: string;
  }) => actions.createGoals(getExplanationGoalInput({ draft, language: locale, question }));

  const createMusicianship = ({
    draft,
    instrument,
  }: {
    draft: OnboardingDraftView;
    instrument: string;
  }) =>
    actions.createGoals({
      goals: [
        {
          details: { instrument, onboardingId: draft.id, subject: t("musicianship") },
          kind: "learn",
          language: locale,
          prompt: draft.prompt,
          title: t("Musicianship for {instrument}", { instrument }),
        },
      ],
      timeZone: getLocalTimeZone(),
    });

  const createInstrument = ({
    draft,
    instrument: { id, name },
  }: {
    draft: OnboardingDraftView;
    instrument: InstrumentChoice;
  }) =>
    actions.createGoals({
      goals: [
        {
          details: { onboardingId: draft.id, subject: name },
          instrument: id,
          kind: "learn",
          language: locale,
          prompt: draft.prompt,
          title: name,
        },
      ],
      timeZone: getLocalTimeZone(),
    });

  return { createExplanation, createInstrument, createMusicianship };
}
