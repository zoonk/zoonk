"use client";

import { type OnboardingPurpose } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type FlowState } from "../_utils/answered-step";
import { followUpDraft } from "../_utils/follow-up-draft";
import { type Choice, ChoiceList } from "../choice-list";
import { type OnboardingAnswer } from "../onboarding-actions";
import { type LevelChoice, LevelChoiceList, toLevelAnswer } from "./level-choices";
import { StepForm } from "./step-form";
import { TextField } from "./text-field";

type StepProps = { onAnswer: (input: OnboardingAnswer) => void; pending: boolean; subject: string };

export function PurposeStep({
  initialPurpose,
  onAnswer,
  pending,
  subject,
}: StepProps & { initialPurpose: OnboardingPurpose | null }) {
  const t = useExtracted();
  const [purpose, setPurpose] = useState(initialPurpose);

  const choices: Choice<OnboardingPurpose>[] = [
    {
      description: t("I want a quick look at the big ideas"),
      label: t("Get an overview"),
      value: "overview",
    },
    {
      description: t("I want to go deeper, one level at a time"),
      label: t("Understand it well"),
      value: "deep",
    },
    { label: t("Use it at work"), value: "work" },
    {
      description: t("I want to learn what I need for a new role and build a portfolio"),
      label: t("Change careers"),
      value: "careerChange",
    },
    {
      description: t("I want to get back to the level I had"),
      label: t("Refresh what I studied"),
      value: "refresh",
    },
  ];

  return (
    <StepForm
      canContinue={purpose !== null}
      subject={subject}
      onContinue={() => purpose && onAnswer({ purpose, question: "purpose" })}
      onSkip={() => onAnswer({ purpose: "other", question: "purpose" })}
      pending={pending}
      reason={t("This tells me how deep your lessons should go.")}
      title={t({
        description: "Asks what the learner hopes to get out of learning this subject.",
        message: "What do you want from it?",
      })}
    >
      <ChoiceList
        choices={choices}
        label={t({
          description: "Asks what the learner hopes to get out of learning this subject.",
          message: "What you want from it",
        })}
        onChange={setPurpose}
        readOnly={pending}
        value={purpose}
      />
    </StepForm>
  );
}

export function LevelStep({
  initialLevel = null,
  onAnswer,
  pending,
  subject,
  testMinutes,
}: StepProps & { initialLevel?: LevelChoice | null; testMinutes: number }) {
  const t = useExtracted();
  const [level, setLevel] = useState<LevelChoice | null>(initialLevel);

  return (
    <StepForm
      canContinue={level !== null}
      subject={subject}
      onContinue={() => level && onAnswer({ ...toLevelAnswer(level), question: "level" })}
      onSkip={() => onAnswer({ level: null, question: "level" })}
      pending={pending}
      reason={t("This tells me where your lessons should start.")}
      title={t("How much do you already know?")}
    >
      <LevelChoiceList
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

  const copy: Record<ExamTarget, Record<"label" | "title", string> & { placeholder?: string }> = {
    admission: {
      label: t("Your target"),
      placeholder: t("E.g., medicine, 750 points"),
      title: t("Which course and score are you aiming for?"),
    },
    position: { label: t("Position"), title: t("Which position are you applying for?") },
    score: {
      label: t("Your target"),
      placeholder: t({
        description: "An example score: a band is an IELTS-style score.",
        message: "E.g., band 7, 100 points",
      }),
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
  subject,
}: StepProps & { initialValue: string; question: ExamTarget }) {
  const copy = useExamTargetCopy(question);
  const [value, setValue] = useState(initialValue);

  return (
    <StepForm
      canContinue={value.trim().length > 0}
      onContinue={() => onAnswer(toTextAnswer(value.trim()))}
      onSkip={() => onAnswer(toTextAnswer(null))}
      pending={pending}
      subject={subject}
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

export type FollowUpPage = { goalId: string; index: number; next: () => void };

export function useFollowUpPage({ current, history, view }: FlowState, leave: () => void) {
  const [position, setPosition] = useState(0);
  const last = Math.max(0, view.followUps.length - 1);
  const index = current === "followUps" ? Math.min(position, last) : 0;
  const previous = history.at(-1);

  function back() {
    if (index > 0) {
      setPosition(index - 1);
      return;
    }

    setPosition(previous === "followUps" ? last : 0);
    leave();
  }

  return {
    back: index > 0 || previous ? back : undefined,
    page: { goalId: view.goal.id, index, next: () => setPosition(index + 1) },
    previousQuestion: view.followUps[index - 1],
    screen: current === "followUps" ? `followUps-${index}` : current,
  };
}

export function FollowUpsStep({
  initialAnswers,
  onAnswer,
  page,
  pending,
  questions,
  subject,
}: StepProps & { initialAnswers: string[]; page: FollowUpPage; questions: string[] }) {
  const t = useExtracted();
  const draft = followUpDraft(page.goalId);

  const first = useBrowserValue(
    () =>
      questions.length > 1 ? draft.read(questions[0] ?? subject, initialAnswers[0] ?? "") : null,
    () => null,
  );

  const [edited, setEdited] = useState<string[] | null>(null);
  const answers = edited ?? (first === null ? initialAnswers : initialAnswers.with(0, first));
  const { index } = page;
  const question = questions[index] ?? subject;
  const answer = answers[index] ?? "";

  function advance(value: string) {
    const updated = answers.with(index, value);

    if (index + 1 < questions.length) {
      draft.keep(question, initialAnswers[index] ?? "", value.trim());
      setEdited(updated);
      page.next();
      return;
    }

    onAnswer({ answers: updated.map((word) => word.trim() || null), question: "followUps" });
  }

  return (
    <StepForm
      canContinue={answer.trim().length > 0}
      key={index}
      onContinue={() => advance(answer)}
      onSkip={() => advance("")}
      pending={pending}
      subject={subject}
      title={question}
    >
      <TextField
        hideLabel
        label={question}
        onChange={(value) => setEdited(answers.with(index, value))}
        placeholder={t("Your answer")}
        value={answer}
      />
    </StepForm>
  );
}
