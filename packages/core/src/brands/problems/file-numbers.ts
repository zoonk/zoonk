import { type QuickChart } from "@zoonk/ai/tasks/explain/quick-explanation";
import { normalizeString } from "@zoonk/utils/string";
import { type ChartVisual } from "../../library/steps/contract/step-contract";

const MIN_POINTS = 3;
const MAX_POINTS = 12;
const NUMBER = /[-−]?\d(?:[\d.,\u00A0\u202F']*\d)?/gu;

const GROUPED =
  /^[-−]?\d{1,3}(?:(?<group>[.,\u00A0\u202F'])\d{3})(?:\k<group>\d{3})*(?:[.,]\d+)?$/u;

/**
 * A number as a file writes it, in either convention: "12,600" and "12.600" are both twelve thousand
 * six hundred, "3,5" and "3.5" both three and a half. Null when it reads as neither.
 */
function parseFileNumber(text: string): number | null {
  const compact = text.trim().replace("−", "-");
  const group = GROUPED.exec(compact)?.groups?.group;
  const plain = group ? compact.replaceAll(group, "") : compact;
  const value = Number(plain.replace(",", "."));

  return plain === "" || Number.isNaN(value) ? null : value;
}

function listNumbers(text: string): string[] {
  return text.match(NUMBER) ?? [];
}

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
  const [number, ...others] = listNumbers(value);

  if (!wanted || !number || others.length > 0) {
    return null;
  }

  const isWritten = lines.some((line) => {
    // The label's own digits ("9 am") never stand in for the value.
    const rest = normalizeString(line).replace(wanted, " ");
    return normalizeString(line).includes(wanted) && listNumbers(rest).includes(number);
  });

  return isWritten ? parseFileNumber(number) : null;
}

/**
 * The chart the writer asked for, drawn only from pairs the file has: one point it can't find drops
 * the whole chart, since a chart missing a bar misleads as much as a wrong one.
 */
export function toCheckedChart({
  chart,
  file,
  fileName,
}: {
  chart: QuickChart;
  file: string;
  fileName: string;
}): ChartVisual | null {
  const { categoryLabel, points, title, unit, valueLabel } = chart;
  const lines = file.split(/\r?\n/u);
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
    kind: "chart",
    series: [{ name: valueLabel, values: checked }],
    source: fileName,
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

  const written = new Set(listNumbers(file).map((number) => parseFileNumber(number)));
  return listNumbers(line).every((number) => written.has(parseFileNumber(number))) ? line : null;
}
