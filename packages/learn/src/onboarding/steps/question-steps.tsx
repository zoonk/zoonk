"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { type OnboardingAnswer } from "../onboarding-actions";
import {
  type LevelChoice,
  LevelChoiceList,
  type PlayedInstrument,
  toLevelAnswer,
  useLevelTitle,
} from "./level-choices";
import { StepForm } from "./step-form";
import { TextField } from "./text-field";

type StepProps = { onAnswer: (input: OnboardingAnswer) => void; pending: boolean };

export function LevelStep({
  initialLevel = null,
  instrument = null,
  isLanguage,
  onAnswer,
  pending,
  testMinutes,
}: StepProps & {
  initialLevel?: LevelChoice | null;
  instrument?: PlayedInstrument;
  isLanguage: boolean;
  testMinutes: number;
}) {
  const t = useExtracted();
  const title = useLevelTitle(instrument);
  const [level, setLevel] = useState<LevelChoice | null>(initialLevel);

  return (
    <StepForm
      canContinue={level !== null}
      onContinue={() => level && onAnswer({ ...toLevelAnswer(level), question: "level" })}
      onSkip={() => onAnswer({ level: null, question: "level" })}
      pending={pending}
      reason={t("This tells me where your lessons should start.")}
      title={title}
    >
      <LevelChoiceList
        instrument={instrument}
        isLanguage={isLanguage}
        onChange={setLevel}
        readOnly={pending}
        testMinutes={testMinutes}
        value={level}
      />
    </StepForm>
  );
}

export type ExamTarget = "admission" | "position" | "score";

function toTextAnswer(value: string | null): OnboardingAnswer {
  return { question: "target", target: value };
}

function useExamTargetCopy(question: ExamTarget) {
  const t = useExtracted();

  const aim = t("This tells me what your plan should aim for.");

  const copy: Record<
    ExamTarget,
    Record<"label" | "reason" | "title", string> & { placeholder?: string; skipLabel?: string }
  > = {
    admission: {
      label: t("Your target"),
      placeholder: t("E.g., medicine, 750 points"),
      reason: aim,
      title: t("Which course and score are you aiming for?"),
    },
    position: {
      label: t("Position"),
      reason: t("Each position has its own exam, so I need yours to build your plan."),
      skipLabel: t("I don’t know yet"),
      title: t("Which position are you applying for?"),
    },
    score: {
      label: t("Your target"),
      placeholder: t({
        description: "An example score: a band is an IELTS-style score.",
        message: "E.g., band 7, 100 points",
      }),
      reason: aim,
      title: t("What score do you need?"),
    },
  };

  return copy[question];
}

export function TextStep({
  initialValue,
  onAnswer,
  pending,
  question,
}: StepProps & { initialValue: string; question: ExamTarget }) {
  const copy = useExamTargetCopy(question);
  const [value, setValue] = useState(initialValue);

  return (
    <StepForm
      canContinue={value.trim().length > 0}
      onContinue={() => onAnswer(toTextAnswer(value.trim()))}
      onSkip={() => onAnswer(toTextAnswer(null))}
      pending={pending}
      reason={copy.reason}
      skipLabel={copy.skipLabel}
      title={copy.title}
    >
      <TextField
        label={copy.label}
        onChange={setValue}
        placeholder={copy.placeholder}
        value={value}
      />
    </StepForm>
  );
}
