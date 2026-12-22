import { type QuickChart } from "@zoonk/ai/tasks/explain/quick-explanation";
import { normalizeString } from "@zoonk/utils/string";
import { listWrittenNumbers, parseWrittenNumber } from "../../library/sources/written-numbers";
import { type ChartVisual } from "../../library/steps/contract/step-contract";

const MIN_POINTS = 3;
const MAX_POINTS = 12;

/** One line of the file holds both the label and the value, so the pair is the file's own. */
function findPointValue({
  label,
  lines,
  value,
}: {
  label: string;
  lines: readonly string[];
  value: string;
}): number | null {
  const wanted = normalizeString(label);
  const [number, ...others] = listWrittenNumbers(value);

  if (!wanted || !number || others.length > 0) {
    return null;
  }

  const isWritten = lines.some((line) => {
    // The label's own digits ("9 am") never stand in for the value.
    const rest = normalizeString(line).replace(wanted, " ");
    return normalizeString(line).includes(wanted) && listWrittenNumbers(rest).includes(number);
  });

  return isWritten ? parseWrittenNumber(number) : null;
}

/**
 * The chart the writer asked for, drawn only from pairs the file has: one point it can't find drops
 * the whole chart, since a chart missing a bar misleads as much as a wrong one.
 */
export function toCheckedChart({
  chart,
  file,
}: {
  chart: QuickChart;
  file: { id: string; text: string };
}): ChartVisual | null {
  const { categoryLabel, points, title, unit, valueLabel } = chart;
  const lines = file.text.split(/\r?\n/u);
  const values = points.map(({ label, value }) => findPointValue({ label, lines, value }));
  const checked = values.filter((value) => value !== null);
  const labels = points.map((point) => point.label.trim());

  if (
    checked.length !== points.length ||
    points.length < MIN_POINTS ||
    points.length > MAX_POINTS ||
    new Set(labels).size !== labels.length ||
    ![categoryLabel, title, valueLabel].every((text) => text.trim())
  ) {
    return null;
  }

  return {
    axisStart: null,
    categories: labels,
    categoryLabel,
    chart: chart.chart,
    fileId: file.id,
    kind: "chart",
    series: [{ name: valueLabel, values: checked }],
    source: null,
    title,
    unit: unit?.trim() || null,
    valueLabel,
  };
}

/** The one line about a file, kept only when every number in it is the file's. */
export function toCheckedFileLine({
  file,
  line,
}: {
  file: string | null;
  line: string;
}): string | null {
  // A row copied as it is says nothing to the person who sent it.
  if (!file || !line || line.includes("|")) {
    return null;
  }

  const written = new Set(listWrittenNumbers(file).map((number) => parseWrittenNumber(number)));

  return listWrittenNumbers(line).every((number) => written.has(parseWrittenNumber(number)))
    ? line
    : null;
}
