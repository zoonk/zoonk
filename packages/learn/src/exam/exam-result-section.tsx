"use client";

import { type ExamResultInput } from "@zoonk/core/exams/results/exam-result-contract";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleCheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useId, useState } from "react";
import { PAGE_SECTION_TITLE_CLASS } from "../_components/page";
import { ChangeSaveError } from "../_components/save-error";
import { CHOICE_CARD_PICKED_CLASS } from "../onboarding/choice-styles";
import { useExamScreen } from "./exam-context";

const PASSED_VALUES = ["yes", "no", "unknown"] as const;

type Passed = (typeof PASSED_VALUES)[number];

const OPTION_CLASS = cn(
  "border-border flex min-h-11 min-w-max flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm",
  CHOICE_CARD_PICKED_CLASS,
);

function toPassed(value: Passed): boolean | null {
  if (value === "unknown") {
    return null;
  }

  return value === "yes";
}

function useScale(): NonNullable<ExamResultInput["scale"]> {
  const { exam } = useExamScreen();
  return exam.scoring.scale ?? (exam.scoring.method === "irt" ? "irt" : "points");
}

type ResultAnswers = { maxScore: string; passed: Passed; score: string };

function toPassedValue(passed: boolean | null): Passed {
  if (passed === null) {
    return "unknown";
  }

  return passed ? "yes" : "no";
}

/** What the form starts from. A score saved on another scale can't be said on this one. */
function useSavedAnswers(scale: NonNullable<ExamResultInput["scale"]>): ResultAnswers {
  const { exam } = useExamScreen();
  const { result } = exam;
  const scored = result?.scale === scale ? result : null;

  return {
    maxScore: String(scored?.maxScore ?? ""),
    passed: toPassedValue(result?.passed ?? null),
    score: String(scored?.score ?? ""),
  };
}

type ScoreField = { label: string; max?: number; min: number; step?: number };

function useScoreField(scale: NonNullable<ExamResultInput["scale"]>): ScoreField {
  const t = useExtracted();
  const plain = { label: t("Your score"), min: 0 };

  const fields: Record<typeof scale, ScoreField> = {
    ap: { label: t("Your AP score (1 to 5)"), max: 5, min: 1, step: 1 },
    irt: { label: t("Your score (the average, if there are several)"), min: 0 },
    percent: plain,
    points: plain,
    sat: { label: t("Your total score (400 to 1600)"), max: 1600, min: 400, step: 10 },
    toefl: { label: t("Your total band (1 to 6)"), max: 6, min: 1, step: 0.5 },
  };

  return fields[scale];
}

function ReportedResult() {
  const format = useFormatter();
  const t = useExtracted();
  const { exam } = useExamScreen();
  const { result } = exam;

  if (!result) {
    return null;
  }

  return (
    <p className="flex items-start gap-2 text-sm" role="status">
      <LineMarker aria-hidden="true">
        <CircleCheckIcon className="text-success-text size-4" />
      </LineMarker>
      {result.score === null
        ? t("Result saved. Thank you for telling us.")
        : t("Result saved: {score}. Thank you for telling us.", {
            score: format.number(result.score),
          })}
    </p>
  );
}

export function ExamResultSection() {
  const t = useExtracted();
  const { actions, exam } = useExamScreen();
  const scale = useScale();
  const field = useScoreField(scale);
  const scoreId = useId();
  const maxId = useId();
  const saved = useSavedAnswers(scale);
  const [edits, setEdits] = useState<Partial<ResultAnswers>>({});
  const [status, setStatus] = useState<"error" | "idle" | "pending" | "saved">("idle");

  if (exam.stage !== "afterExam" && exam.stage !== "examDay") {
    return null;
  }

  const { maxScore, passed, score } = { ...saved, ...edits };
  const edit = (next: Partial<ResultAnswers>) => setEdits((current) => ({ ...current, ...next }));

  const parsedScore = score.trim() === "" ? null : Number(score);
  const parsedMax = maxScore.trim() === "" ? null : Number(maxScore);

  // An untouched score goes out as it was saved, on whatever scale: a save replaces the whole result.
  const kept = edits.score === undefined && edits.maxScore === undefined ? exam.result : null;

  const scored = kept ?? {
    maxScore: scale === "points" ? parsedMax : null,
    scale: parsedScore === null ? null : scale,
    score: parsedScore,
  };

  const changed = score !== saved.score || maxScore !== saved.maxScore || passed !== saved.passed;

  const canSave = changed && (scored.score !== null || passed !== "unknown");

  async function submit() {
    setStatus("pending");

    const reported = await actions.report({
      maxScore: scored.maxScore,
      passed: toPassed(passed),
      scale: scored.scale,
      score: scored.score,
    });

    setStatus(reported ? "saved" : "error");
  }

  return (
    <section aria-labelledby="exam-result-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className={PAGE_SECTION_TITLE_CLASS} id="exam-result-title">
          {t("How did it go?")}
        </h2>
        <p className="text-muted-foreground text-sm">
          {t("Add your official result when it comes out. You can change it later.")}
        </p>
      </div>

      {status === "saved" || (exam.result && status === "idle") ? <ReportedResult /> : null}

      <form
        className="flex flex-col gap-4 md:max-w-md"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor={scoreId}>{field.label}</Label>
          <div className="flex items-center gap-2">
            <Input
              id={scoreId}
              inputMode="decimal"
              max={field.max}
              min={field.min}
              onChange={(event) => edit({ score: event.target.value })}
              step={field.step ?? "any"}
              type="number"
              value={score}
            />
            {scale === "points" && (
              <>
                <Label className="text-muted-foreground shrink-0 font-normal" htmlFor={maxId}>
                  {t("out of")}
                </Label>
                <Input
                  id={maxId}
                  inputMode="decimal"
                  min={0}
                  onChange={(event) => edit({ maxScore: event.target.value })}
                  step="any"
                  type="number"
                  value={maxScore}
                />
              </>
            )}
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm leading-none font-medium">{t("Did you pass?")}</legend>
          <RadioGroup
            className="flex flex-wrap gap-2"
            onValueChange={(value) =>
              edit({ passed: PASSED_VALUES.find((option) => option === value) ?? "unknown" })
            }
            value={passed}
          >
            {(
              [
                [
                  "yes",
                  t({
                    description:
                      "[pass-option] Affirmative answer to whether the learner passed the exam.",
                    message: "Yes",
                  }),
                ],
                [
                  "no",
                  t({
                    description:
                      "[pass-option] Negative answer to whether the learner passed the exam.",
                    message: "No",
                  }),
                ],
                [
                  "unknown",
                  t({
                    description:
                      "[pass-status] Option for a learner who does not know yet if they passed.",
                    message: "Not yet",
                  }),
                ],
              ] as const
            ).map(([value, label]) => (
              <RadioGroupOption className={OPTION_CLASS} key={value}>
                <RadioGroupItem value={value} />
                {label}
              </RadioGroupOption>
            ))}
          </RadioGroup>
        </fieldset>

        {status === "error" && <ChangeSaveError />}

        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- Saves one section of a page that goes on under it. */}
        <Button
          busy={status === "pending"}
          className="sm:self-start"
          disabled={!canSave}
          focusableWhenDisabled
          icon={<CheckIcon aria-hidden="true" />}
          size="lg"
          type="submit"
        >
          {t("Save my result")}
        </Button>
      </form>
    </section>
  );
}
