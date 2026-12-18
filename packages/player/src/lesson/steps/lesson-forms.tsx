"use client";

import {
  type FormContent,
  type Presentation,
  type PresentationRequest,
} from "@zoonk/core/library/presentations/contract";
import { RichTable } from "@zoonk/learn/_components/rich-table";
import { CodeBlock } from "@zoonk/learn/code/code-listing";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowLeftRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useId, useState } from "react";
import { keyedByPosition } from "../../activities/_utils/position-keys";
import { ActivityExplore } from "../../activities/activity-explore";
import { ModelShapes } from "../../activities/formula-model/model-shapes";
import { useLessonPlayerConfig } from "../lesson-player-context";

type Form = PresentationRequest["form"];

function useFormLabels() {
  const t = useExtracted();

  return {
    chart: t("Chart"),
    code: t("Code"),
    diagram: t("Diagram"),
    explorable: t("Explore"),
    scene: t("Scene"),
    table: t("Table"),
    timeline: t("Timeline"),
    workedSteps: t("Steps"),
  };
}

function Drawing({ drawing, labelId }: { drawing: FormContent; labelId: string }) {
  const t = useExtracted();

  switch (drawing.form) {
    case "diagram":
      return (
        <div role="img" aria-label={drawing.shapes.alt}>
          <ModelShapes shapes={drawing.shapes} values={{}} />
        </div>
      );
    case "explorable":
      return <ActivityExplore content={drawing.explore} labelId={labelId} />;
    case "table":
      return (
        <RichTable
          align={[]}
          header={drawing.table.headings}
          label={t("Table")}
          renderCell={(cell) => <LessonRichText text={cell} />}
          rows={drawing.table.rows}
        />
      );
    case "timeline":
    case "chart":
      return <LessonVisual visual={drawing.visual} />;
    case "code":
      return <CodeBlock code={drawing.code} language={null} />;
    case "scene":
      return (
        <p>
          <LessonRichText text={drawing.scene} />
        </p>
      );
    case "workedSteps":
      return (
        <ol className="flex list-decimal flex-col gap-2 ps-5">
          {keyedByPosition(drawing.steps, (step) => step).map(({ item, key }) => (
            <li key={key}>
              <LessonRichText text={item} />
            </li>
          ))}
        </ol>
      );
    default:
      return drawing satisfies never;
  }
}

export function LessonForms({
  children,
  stepId,
  idea,
}: {
  children: ReactNode;
  stepId: string;
  idea: string;
}) {
  const { adapters } = useLessonPlayerConfig();
  const presentation = adapters.presentation;

  if (!presentation || presentation.view.stepId !== stepId) {
    return children;
  }

  return (
    <Forms key={stepId} change={presentation.change} idea={idea} initial={presentation.view}>
      {children}
    </Forms>
  );
}

function Forms({
  children,
  change,
  idea,
  initial,
}: {
  children: ReactNode;
  change: (input: PresentationRequest) => Promise<Presentation | null>;
  idea: string;
  initial: Presentation;
}) {
  const t = useExtracted();
  const labels = useFormLabels();
  const labelId = useId();
  const [view, setView] = useState(initial);
  const [selected, setSelected] = useState(initial.lead);
  const [pending, setPending] = useState<Form | null>(null);
  const [failed, setFailed] = useState(false);

  const forms = [
    ...new Set([
      ...(view.original ? [view.original] : []),
      ...view.ready.map((item) => item.form),
      ...view.available,
    ]),
  ];

  const { stepId } = view;
  const options = forms.filter((form) => form !== selected);

  async function flip(form: Form) {
    setFailed(false);

    if (view.available.includes(form)) {
      setPending(form);
      const { data } = await safeAsync(() => change({ action: "prepare", form, stepId }));
      setPending(null);

      if (data?.stepId === stepId) {
        setView(data);
      }

      if (!data || data.stepId !== stepId || !data.ready.some((item) => item.form === form)) {
        setFailed(true);
        return;
      }
    }

    setSelected(form);
    await safeAsync(() => change({ action: "picked", form, stepId }));
  }

  return (
    <>
      <div className="flex w-full flex-col gap-2">
        <span id={labelId} hidden>
          {idea}
        </span>
        <div className="flex flex-col gap-4" hidden={!view.original || selected !== view.original}>
          {children}
        </div>
        {view.ready.map((item) => (
          <div key={item.form} hidden={item.form !== selected}>
            <Drawing drawing={item} labelId={labelId} />
          </div>
        ))}
        <div className="flex flex-wrap justify-center gap-2 empty:hidden">
          {options.map((form) => (
            <Button
              key={options.length === 1 ? "flip" : form}
              busy={pending === form}
              disabled={pending !== null && pending !== form}
              size="sm"
              variant="ghost"
              icon={<ArrowLeftRightIcon aria-hidden="true" />}
              onClick={() => void flip(form)}
            >
              {labels[form]}
            </Button>
          ))}
        </div>
        <span className="sr-only" role="status">
          {selected && labels[selected]}
        </span>
        {failed && (
          <p className="text-muted-foreground text-center text-sm" role="status">
            {t("This view is unavailable.")}
          </p>
        )}
      </div>
      {view.worldLine && (
        <aside className="border-border border-s-2 ps-4 text-base leading-relaxed">
          {view.worldLine}
        </aside>
      )}
    </>
  );
}
