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
import { CARD_CLASS, DOCKED_BLEED_CLASS, TeachingDrawing } from "./teaching-drawing";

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
  const t = useExtracted();

  if (figure.status === "failed") {
    return (
      <p className="px-4 text-sm" role="status">
        {t("Something went wrong. Try again.")}
      </p>
    );
  }

  const drawing = <TeachingDrawing form={figure.form} />;

  if (figure.status === "drawing" || !figure.content) {
    return drawing;
  }

  return (
    <Suspense fallback={drawing}>
      <FigureBody fallback={drawing} content={figure.content} labelId={labelId} />
    </Suspense>
  );
}

function useStatusLine(status: TeachingChangeView["status"]): string | null {
  const t = useExtracted();
  return status === "undone" ? t("Undone. Your lessons stay as they were.") : null;
}

/**
 * A change to how the goal's lessons teach: Apply, labeled with what it reaches, comes right under
 * the title so a phone reaches it without scrolling past the drawing of this screen in the new
 * form, which follows as its preview. Apply shows once the drawing passed its checks, and again
 * after Undo.
 */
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
  const applyLabel = t("Apply here and to next lessons");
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
        {figure ? formName(figure.form) : change.text}
      </h3>

      <p className="text-sm">{change.text}</p>

      <TeachingDecision
        applyLabel={applyLabel}
        cardRef={cardRef}
        change={change}
        question={question}
        undoLabel={undoLabel}
      />

      <StatusRegion className="text-muted-foreground text-sm">{statusLine}</StatusRegion>

      {figure && (
        <div className={DOCKED_BLEED_CLASS}>
          <FigureFrame figure={figure} labelId={titleId} />
        </div>
      )}
    </section>
  );
}
