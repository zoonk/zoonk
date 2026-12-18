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

  if (!applied && !view?.available.length && !view?.ready.length && !view?.worldLine) {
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

/** A drawing the learner changes with sliders is named Explore, whatever form asked for it. */
function shownForm(item: FormContent | AppliedFigure): Form {
  return "explore" in item && item.explore.template === "formulaModel" ? "explorable" : item.form;
}

const ORIGINAL = "original";

type FormEntry = { content?: FormContent | AppliedFigure; form: Form; key: string; shown: Form };

/**
 * The lesson's own drawing stays among the flips even when a drawing of the same form replaced it.
 * Two drawings that would carry the same name keep one: the one on screen, else the first.
 */
function listForms({
  applied,
  selected,
  view,
}: {
  applied?: AppliedFigure;
  selected: string | null;
  view: Presentation;
}) {
  const ready: (FormContent | AppliedFigure)[] = applied
    ? [applied, ...view.ready.filter((item) => item.form !== applied.form)]
    : view.ready;

  const entries: FormEntry[] = [
    ...(view.original ? [{ form: view.original, key: ORIGINAL, shown: view.original }] : []),
    ...ready.map((item) => ({
      content: item,
      form: item.form,
      key: item.form,
      shown: shownForm(item),
    })),
    ...view.available.map((form) => ({ form, key: form, shown: form })),
  ];

  const kept: FormEntry[] = [];

  const onScreenFirst = entries.toSorted(
    (a, b) => Number(b.key === selected) - Number(a.key === selected),
  );

  for (const entry of onScreenFirst) {
    if (!kept.some((other) => other.key === entry.key || other.shown === entry.shown)) {
      kept.push(entry);
    }
  }

  return entries.filter((entry) => kept.includes(entry));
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
  const [pick, setPick] = useState<{ changeId?: string; key: string } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const lead = view.lead === view.original ? ORIGINAL : view.lead;
  const selected = pick && pick.changeId === applied?.changeId ? pick.key : (applied?.form ?? lead);
  const entries = listForms({ applied, selected, view });

  const { stepId } = view;
  const options = entries.filter((entry) => entry.key !== selected);
  const shown = entries.find((entry) => entry.key === selected);

  async function flip(entry: FormEntry) {
    setFailed(false);

    if (change && !entry.content && entry.key !== ORIGINAL) {
      setPending(entry.key);

      const { data } = await safeAsync(() =>
        change({ action: "prepare", form: entry.form, stepId }),
      );

      setPending(null);

      if (data?.stepId === stepId) {
        setView(data);
      }

      if (!data || data.stepId !== stepId || !data.ready.some((item) => item.form === entry.form)) {
        setFailed(true);
        return;
      }
    }

    setPick({ changeId: applied?.changeId, key: entry.key });

    if (change) {
      await safeAsync(() => change({ action: "picked", form: entry.form, stepId }));
    }
  }

  return (
    <>
      <div className="flex w-full flex-col gap-2">
        <span id={labelId} hidden>
          {idea}
        </span>
        <div className="flex flex-wrap justify-end gap-2 empty:hidden">
          {options.map((entry) => (
            <Button
              key={options.length === 1 ? "flip" : entry.key}
              busy={pending === entry.key}
              disabled={pending !== null && pending !== entry.key}
              size="sm"
              variant="ghost"
              icon={<ArrowLeftRightIcon aria-hidden="true" />}
              onClick={() => void flip(entry)}
            >
              {labels[entry.shown]}
            </Button>
          ))}
        </div>
        <div className="flex flex-col gap-4" hidden={selected !== ORIGINAL && selected !== null}>
          {children}
        </div>
        {entries.map(
          (entry) =>
            entry.content && (
              <div key={entry.key} hidden={entry.key !== selected}>
                <Drawing
                  drawing={entry.content}
                  heading={idea.split("\n\n", 1)[0]}
                  labelId={labelId}
                />
              </div>
            ),
        )}
        <span className="sr-only" role="status">
          {shown && labels[shown.shown]}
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
