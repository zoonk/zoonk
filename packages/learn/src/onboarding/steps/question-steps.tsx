"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { ChoiceList } from "../choice-list";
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
    Record<"reason" | "title", string> & { placeholder?: string; skipLabel?: string }
  > = {
    admission: {
      placeholder: t("E.g., medicine, 750 points"),
      reason: aim,
      title: t("Which course and score are you aiming for?"),
    },
    position: {
      reason: t("Each position has its own exam, so I need yours to build your plan."),
      skipLabel: t("I don’t know yet"),
      title: t("Which position are you applying for?"),
    },
    score: {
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

/** No job is named so, since a name is never empty. */
const ANOTHER_JOB = "";

/** The jobs of the learner's selection that are known here, and a field for any other. */
export function JobStep({
  initialValue,
  jobs,
  onAnswer,
  pending,
}: StepProps & { initialValue: string; jobs: readonly string[] }) {
  const t = useExtracted();
  const { reason, title } = useExamTargetCopy("position");
  const isListed = jobs.includes(initialValue);

  const [picked, setPicked] = useState<string | null>(
    isListed || !initialValue ? initialValue || null : ANOTHER_JOB,
  );

  const [typed, setTyped] = useState(isListed ? "" : initialValue);
  const isOther = picked === ANOTHER_JOB;
  const job = isOther ? typed.trim() : picked;

  return (
    <StepForm
      canContinue={Boolean(job)}
      onContinue={() => onAnswer(toTextAnswer(job))}
      pending={pending}
      reason={reason}
      title={title}
    >
      <ChoiceList
        choices={[
          ...jobs.map((name) => ({ label: name, value: name })),
          {
            after: isOther && (
              <TextField hideLabel label={title} onChange={setTyped} value={typed} />
            ),
            label: t({
              description:
                "The last choice under “Which position are you applying for?”, after the positions of a public-service exam that are listed. It opens a field to type another one.",
              message: "Another position",
            }),
            value: ANOTHER_JOB,
          },
        ]}
        label={title}
        onChange={setPicked}
        readOnly={pending}
        value={picked}
      />
    </StepForm>
  );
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
        hideLabel
        label={copy.title}
        onChange={setValue}
        placeholder={copy.placeholder}
        value={value}
      />
    </StepForm>
  );
}
