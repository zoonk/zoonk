"use client";

import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import {
  type TeachingChangeView,
  type TutorFigureView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useExtracted } from "next-intl";
import { Suspense, useId, useRef } from "react";
import { FigureBody } from "../lesson/steps/figure-body";
import { TeachingDecision } from "./teaching-decision";
import { CARD_CLASS, TeachingDrawing } from "./teaching-drawing";

type Form = TutorFigureView["form"];

function useFormName(): (form: Form) => string {
  const t = useExtracted();

  return (form) => {
    switch (form) {
      case "diagram":
      case "explorable":
        return t("Diagrams");
      case "table":
        return t("Tables");
      case "chart":
        return t("Charts");
      case "timeline":
        return t("Timelines");
      case "workedSteps":
        return t("Worked steps");
      case "code":
        return t("Code");

      default:
        return form satisfies never;
    }
  };
}

function FigureFrame({ figure, labelId }: { figure: TutorFigureView; labelId: string }) {
  const drawing = <TeachingDrawing form={figure.form} />;

  if (figure.status === "drawing" || !figure.content) {
    return drawing;
  }

  return (
    <Suspense fallback={drawing}>
      <div className={figure.form === "table" ? "min-h-46" : undefined}>
        <FigureBody fallback={drawing} content={figure.content} labelId={labelId} />
      </div>
    </Suspense>
  );
}

function useStatusLine(status: TeachingChangeView["status"]): string | null {
  const t = useExtracted();
  return status === "undone" ? t("Undone.") : null;
}

export function TutorTeachingCard({
  change,
  question,
}: {
  change: TeachingChangeView;

  question: LessonQuestionResource;
}) {
  const titleId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const t = useExtracted();
  const formName = useFormName();
  const applyLabel = t("Use in my lessons");
  const undoLabel = t("Undo");
  const statusLine = useStatusLine(change.status);

  const { figure } = question;

  return (
    <section
      aria-labelledby={titleId}
      className={CARD_CLASS}
      data-status={change.status}
      ref={cardRef}
      tabIndex={-1}
    >
      <h3 className="text-sm leading-snug font-semibold" id={titleId}>
        {formName(change.form)}
      </h3>

      {figure &&
        (figure.status === "failed" ? (
          <StatusRegion className="text-muted-foreground text-sm">
            {t("I couldn’t draw this example.")}
          </StatusRegion>
        ) : (
          <FigureFrame figure={figure} labelId={titleId} />
        ))}

      <TeachingDecision
        applyLabel={applyLabel}
        cardRef={cardRef}
        change={change}
        question={question}
        undoLabel={undoLabel}
      />

      <StatusRegion className="text-muted-foreground text-sm">{statusLine}</StatusRegion>
    </section>
  );
}
