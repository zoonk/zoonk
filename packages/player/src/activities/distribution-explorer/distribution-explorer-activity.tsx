"use client";
import { getActivityRoundedAnswer } from "@zoonk/core/library/activities/activity-answers";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { useExtracted } from "next-intl";
import { z } from "zod";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityReadout,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ActivityPlot, ActivityPlotArea, ActivityPlotLine } from "../_components/activity-plot";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { controlAnswer, controlPositions } from "../_utils/practice-controls";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import {
  type Interval,
  densityCurve,
  distributionDomain,
  distributionPercentFormat,
  distributionTicks,
  handleStep,
  snapDomain,
} from "./distribution";
import {
  DistributionHandle,
  DistributionMean,
  DistributionTails,
  DistributionTarget,
  DistributionTicks,
} from "./distribution-marks";

const localHandlesSchema = z.object({ from: z.number(), to: z.number() });

type DistributionExplorerProps = ActivityRendererProps<"distributionExplorer">;
type Content = DistributionExplorerProps["content"];

const PLOT_HEIGHT = 208;
const PLOT_PADDING = { bottom: 58, left: 12, right: 12, top: 22 };
const HEADROOM = 1.08;
const FAR_SDS = 40;

function percentBetween(content: Content, range: Interval): number {
  return computeActivityValue({ ...content, fields: { ...content.fields, target: range } }) ?? 0;
}

function farEnds(distribution: Content["fields"]["distribution"]): Interval {
  return distribution.kind === "normal"
    ? {
        from: distribution.mean - FAR_SDS * distribution.sd,
        to: distribution.mean + FAR_SDS * distribution.sd,
      }
    : { from: distribution.min, to: distribution.max };
}

/**
 * A saved answer holds only the share the handles gave. A right one was read with the handles on
 * the target, so a reopened curve puts them there and the picture agrees with the checked answer.
 */
function startingHandles(content: Content, answer: DistributionExplorerProps["answer"]): Interval {
  const { check, fields } = content;

  if (answer?.kind !== "numeric" || check.kind !== "numeric") {
    return fields.handles;
  }

  const { kind, value } = check.tolerance;
  const allowed = kind === "absolute" ? value : value * Math.abs(check.answer);

  return Math.abs(check.answer - answer.value) <= allowed ? fields.target : fields.handles;
}

export function DistributionExplorerActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: DistributionExplorerProps) {
  const t = useExtracted();
  const format = useFormatNumber();
  const { check, fields } = content;
  const { distribution } = fields;

  const [localHandles, setLocalHandles] = usePracticeState("localHandles", localHandlesSchema, () =>
    startingHandles(content, answer),
  );

  // A practice's turn hands the canvas its handles, whatever kind of question comes after it.
  const isHanded = answer?.kind === "inputs" || (content.practice && check.kind === "numeric");

  const handles = isHanded ? { ...fields.handles, ...controlPositions(answer) } : localHandles;

  const isChecked = phase === "checked";
  const rawDomain = distributionDomain(fields);
  const step = handleStep({ ...fields, domain: rawDomain });
  const domain = snapDomain(rawDomain, step);
  const curve = densityCurve(distribution, domain);
  const peak = Math.max(...curve.map((point) => point.y));
  const ends = farEnds(distribution);
  const between = percentBetween(content, handles);
  const below = percentBetween(content, { from: ends.from, to: handles.from });
  const above = percentBetween(content, { from: handles.to, to: ends.to });

  const display = getActivityRoundedAnswer(content);

  const percent = (value: number) =>
    format(
      value,
      !display || display.places === null
        ? distributionPercentFormat({ check })
        : { maximumFractionDigits: display.places, unit: "%" },
    );

  const tail = (value: number) => format(value, distributionPercentFormat({ check, isTail: true }));

  const formatValue = (value: number) => format(value, { unit: fields.unit });
  const space = useSentenceSpace();

  function handleChange(next: Interval) {
    if (isHanded) {
      onAnswerChange(controlAnswer({ ...next }));
      return;
    }

    setLocalHandles(next);

    if (check.kind === "numeric") {
      onAnswerChange({ kind: "numeric", value: percentBetween(content, next) });
    }
  }

  const rangeLabel = t("{label} from {from} to {to}", {
    from: format(handles.from),
    label: fields.valueLabel,
    to: format(handles.to),
  });

  const handleValueText = (value: number) =>
    t("{value}. {share} between the handles.", {
      share: percent(between),
      value: formatValue(value),
    });

  const targetLabel = t("{from} to {to}: {share}", {
    from: format(fields.target.from),
    share: percent(percentBetween(content, fields.target)),
    to: format(fields.target.to),
  });

  const showTarget =
    isChecked && (handles.from !== fields.target.from || handles.to !== fields.target.to);

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="flex items-baseline justify-between gap-3">
        <ActivityCanvasLabel className="text-sm">{rangeLabel}</ActivityCanvasLabel>
        <ActivityReadout aria-hidden="true" className="text-viz-accent">
          {percent(between)}
        </ActivityReadout>
      </div>

      <ActivityPlot
        height={PLOT_HEIGHT}
        padding={PLOT_PADDING}
        scaleLabels
        xDomain={domain}
        yDomain={[0, peak * HEADROOM]}
      >
        <ActivityPlotArea points={densityCurve(distribution, [handles.from, handles.to])} />
        {distribution.kind === "normal" && (
          <DistributionMean label={format(distribution.mean)} value={distribution.mean} />
        )}
        <ActivityPlotLine className="stroke-2" points={curve} />

        <DistributionTicks
          format={(value) => format(value)}
          handles={[handles.from, handles.to]}
          ticks={distributionTicks(distribution, domain).filter(
            (tick) => distribution.kind !== "normal" || tick !== distribution.mean,
          )}
        />

        {showTarget && <DistributionTarget label={targetLabel} target={fields.target} />}

        <DistributionTails
          above={tail(above)}
          below={tail(below)}
          handles={[handles.from, handles.to]}
        />

        <DistributionHandle
          disabled={isChecked}
          label={t("Lower handle")}
          onChange={(from) => handleChange({ ...handles, from })}
          range={{ max: handles.to - step, min: domain[0], step }}
          value={handles.from}
          valueLabel={format(handles.from)}
          valueText={handleValueText(handles.from)}
        />

        <DistributionHandle
          disabled={isChecked}
          label={t("Upper handle")}
          lower={{ label: format(handles.from), value: handles.from }}
          onChange={(to) => handleChange({ ...handles, to })}
          range={{ max: domain[1], min: handles.from + step, step }}
          value={handles.to}
          valueLabel={format(handles.to)}
          valueText={handleValueText(handles.to)}
        />
      </ActivityPlot>

      <ActivityTextAlternative>
        {distribution.kind === "normal"
          ? t(
              "A bell curve of {label}, with an average of {mean} and a standard deviation of {sd}.",
              {
                label: fields.valueLabel,
                mean: formatValue(distribution.mean),
                sd: formatValue(distribution.sd),
              },
            )
          : t("A flat distribution of {label}, from {min} to {max}.", {
              label: fields.valueLabel,
              max: formatValue(distribution.max),
              min: formatValue(distribution.min),
            })}
        {space}
        {t("{between} of values fall between {from} and {to}, {below} below and {above} above.", {
          above: tail(above),
          below: tail(below),
          between: percent(between),
          from: formatValue(handles.from),
          to: formatValue(handles.to),
        })}
        {showTarget && space}
        {showTarget && targetLabel}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
