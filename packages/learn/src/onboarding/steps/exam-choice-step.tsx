"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PageSection, PageSectionTitle } from "../../_components/page";
import { ExamOptionChecks, ExamPickLimit, UnavailableChoice } from "../../plan/exam-choice-picks";
import { useExamChoiceQuestion } from "../../plan/exam-choice-question";
import { ChoiceList } from "../choice-list";
import { type OnboardingAnswer } from "../onboarding-actions";
import { StepForm } from "./step-form";

type Picks = Record<string, string[]>;

type ExamChoiceStepProps = {
  choices: ExamChoiceView[];
  onAnswer: (input: OnboardingAnswer) => void;
  pending: boolean;
};

/** The picks start over from the choices the server sends, which research can change while it's open. */
export function ExamChoiceStep(props: ExamChoiceStepProps) {
  const offered = props.choices.map((choice) => [
    choice.group,
    choice.options.map((option) => option.name),
    choice.subjects,
  ]);

  return <ExamChoiceForm key={JSON.stringify(offered)} {...props} />;
}

/** The choices still asked: once the learner picks another exam, the ones listed with the first go with it. */
function listAsked({ choices, picks }: { choices: ExamChoiceView[]; picks: Picks }) {
  const replaced = choices.findIndex(
    ({ group, replacesOthers, subjects }) => replacesOthers && picks[group]?.[0] !== subjects[0],
  );

  return replaced === -1 ? choices : choices.slice(0, replaced + 1);
}

function ExamChoiceForm({ choices: offered, onAnswer, pending }: ExamChoiceStepProps) {
  const t = useExtracted();

  const [picks, setPicks] = useState<Picks>(() =>
    Object.fromEntries(offered.map((choice) => [choice.group, choice.subjects])),
  );

  const choices = listAsked({ choices: offered, picks });
  const isComplete = choices.every((choice) => (picks[choice.group] ?? []).length > 0);
  // Their exam is settled by now: only the choices listed with it can be left for later.
  const left = choices.length > 1 ? choices.filter((choice) => !choice.replacesOthers) : choices;
  const required = left.some((choice) => choice.required);
  const question = useExamChoiceQuestion();
  // One choice that makes up the whole exam is the screen's question, with the buddy saying why.
  const [only] = choices;
  const isAskedAlone = offered.length === 1 && only?.required;
  const asked = only && (isAskedAlone || only.replacesOthers) ? only : null;

  const answerWith = (picked: Picks) => {
    const chosen = choices.flatMap((choice) => {
      const names = picked[choice.group] ?? [];

      const subjects = choice.options.flatMap((option) =>
        names.includes(option.name) ? [option.name] : [],
      );

      return subjects.length > 0 ? [{ group: choice.group, subjects }] : [];
    });

    // A screen Back reopens after research left the exam no choice has nothing to pick.
    onAnswer({
      choices: chosen.length > 0 ? chosen : null,
      question: "examChoice",
      timeZone: getLocalTimeZone(),
    });
  };

  return (
    <StepForm
      canContinue={isComplete}
      onContinue={() => answerWith(picks)}
      onSkip={required ? undefined : () => onAnswer({ choices: null, question: "examChoice" })}
      pending={pending}
      reason={
        asked
          ? t("Each option is a different exam, so I need yours to build your plan.")
          : undefined
      }
      skipLabel={t("Decide later")}
      title={asked ? question(asked) : t("Subjects")}
    >
      {choices.map((choice) => {
        const options = choice.options.map((option) => ({
          label: option.shortName ?? option.name,
          value: option.name,
        }));

        return (
          <PageSection key={choice.group}>
            {choice !== asked && <PageSectionTitle>{question(choice)}</PageSectionTitle>}
            <UnavailableChoice choice={choice} />

            {choice.take > 1 ? (
              <>
                <ExamPickLimit choice={choice} />

                <ExamOptionChecks
                  choice={choice}
                  numberKeys={choices.length === 1}
                  onChange={(names) => setPicks({ ...picks, [choice.group]: names })}
                  readOnly={pending}
                  value={picks[choice.group] ?? []}
                />
              </>
            ) : (
              <ChoiceList
                choices={options}
                label={choice.group}
                numberKeys={choices.length === 1}
                onChange={(value) => setPicks({ ...picks, [choice.group]: [value] })}
                readOnly={pending}
                value={picks[choice.group]?.[0] ?? null}
              />
            )}
          </PageSection>
        );
      })}
    </StepForm>
  );
}
