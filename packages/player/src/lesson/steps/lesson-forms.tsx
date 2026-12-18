"use client";

import {
  type AppliedFigure,
  type FormContent,
  type Presentation,
  type PresentationRequest,
} from "@zoonk/core/library/presentations/contract";
import { RichTable } from "@zoonk/learn/_components/rich-table";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowLeftRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, use, useId, useState } from "react";
import { keyedByPosition } from "../../activities/_utils/position-keys";
import { ActivityExplore } from "../../activities/activity-explore";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { AppliedFigures } from "./applied-figures";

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

function Drawing({
  drawing,
  labelId,
  heading,
}: {
  drawing: FormContent;
  labelId: string;
  heading?: string;
}) {
  const t = useExtracted();

  switch (drawing.form) {
    case "diagram":
    case "chart":
    case "timeline":
    case "code":
    case "explorable": {
      const { explore } = drawing;

      if (explore.template === "formulaModel" && heading && explore.fields.title === heading) {
        const { title: _title, ...fields } = explore.fields;
        return <ActivityExplore content={{ ...explore, fields }} labelId={labelId} />;
      }

      return <ActivityExplore content={explore} labelId={labelId} />;
    }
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

  const applied = use(AppliedFigures).find((item) => item.stepId === stepId);
  const view = presentation?.view.stepId === stepId ? presentation.view : null;

  if (!view && !applied) {
    return children;
  }

  return (
    <Forms
      key={stepId}
      applied={applied}
      change={presentation?.change}
      idea={idea}
      initial={
        view ?? { available: [], lead: null, original: null, ready: [], stepId, worldLine: null }
      }
    >
      {children}
    </Forms>
  );
}

export function AppliedStepFigure({ stepId, kind }: { stepId: string; kind: string }) {
  const applied = use(AppliedFigures).find((item) => item.stepId === stepId);
  const labelId = useId();
  const t = useExtracted();

  return applied && kind !== "explanation" ? (
    <div className="mx-auto w-full max-w-2xl px-4">
      <span className="sr-only" id={labelId}>
        {t("Drawing")}
      </span>
      <Drawing drawing={applied} labelId={labelId} />
    </div>
  ) : null;
}

function Forms({
  applied,
  children,
  change,
  idea,
  initial,
}: {
  children: ReactNode;
  applied?: AppliedFigure;
  change?: (input: PresentationRequest) => Promise<Presentation | null>;
  idea: string;
  initial: Presentation;
}) {
  const t = useExtracted();
  const labels = useFormLabels();
  const labelId = useId();
  const [view, setView] = useState(initial);
  const [pick, setPick] = useState<{ changeId?: string; form: Form } | null>(null);

  const selected =
    pick && pick.changeId === applied?.changeId ? pick.form : (applied?.form ?? view.lead);

  const ready = applied
    ? [applied, ...view.ready.filter((item) => item.form !== applied.form)]
    : view.ready;

  const [pending, setPending] = useState<Form | null>(null);
  const [failed, setFailed] = useState(false);

  const forms = [
    ...new Set([
      ...(view.original ? [view.original] : []),
      ...ready.map((item) => item.form),
      ...view.available,
    ]),
  ];

  const { stepId } = view;
  const options = forms.filter((form) => form !== selected);

  async function flip(form: Form) {
    setFailed(false);

    if (change && form !== applied?.form && view.available.includes(form)) {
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

    setPick({ changeId: applied?.changeId, form });

    if (change) {
      await safeAsync(() => change({ action: "picked", form, stepId }));
    }
  }

  return (
    <>
      <div className="flex w-full flex-col gap-2">
        <span id={labelId} hidden>
          {idea}
        </span>
        <div className="flex flex-wrap justify-end gap-2 empty:hidden">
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
        <div
          className="flex flex-col gap-4"
          hidden={applied?.form === selected || selected !== view.original}
        >
          {children}
        </div>
        {ready.map((item) => (
          <div key={item.form} hidden={item.form !== selected}>
            <Drawing drawing={item} heading={idea.split("\n\n", 1)[0]} labelId={labelId} />
          </div>
        ))}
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
