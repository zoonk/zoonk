import { type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import { writtenVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { basisProblem } from "../activities/publication-proof";
import { drawShapes, shapesSchema } from "../activities/templates/shapes";
import { validateExploreActivity } from "../activities/validate-activity";
import { drawWrittenVisual } from "../quality/_utils/drawn-visuals";
import { type FormContent, codeSchema, sceneSchema, stepsSchema, tableSchema } from "./contract";
import { drawDisplacement } from "./displacement";

const numbers = /[+−-]?\p{N}+(?:[.,]\p{N}+)*/gu;
const slot = /\{(?<index>\d+)\}/gu;

function fillSlots(template: string, values: string[]) {
  return template.replaceAll(slot, (_, index: string) => values[Number(index)] ?? "");
}

function measurements(template: string) {
  const first = template.indexOf("{0}");

  if (first === -1) {
    return "";
  }

  const end = template.lastIndexOf("}") + 1;
  const unit = /^(?:[ \t]*[\p{L}\p{M}%°/]+){1,2}/u.exec(template.slice(end))?.[0] ?? "";
  return template.slice(first, end) + unit;
}

export function worldCase(text: string) {
  const values = text.match(numbers) ?? [];
  const parts = text.split(numbers);

  const template = parts
    .map((part, index) => (index === values.length ? part : `${part}{${index}}`))
    .join("");

  const scales = fillSlots(template, values) === text ? [1] : [];
  return { scales, text: template, values };
}

export function proveWorldTake({
  line,
  scale,
  text,
}: {
  line: string | null;
  scale: number;
  text: string;
}) {
  const source = worldCase(text);

  if (!line?.trim() || !source.scales.includes(scale) || /[{}]/u.test(text)) {
    return null;
  }

  const slots = line.match(slot) ?? [];
  const rest = line.replaceAll(slot, "");

  if (
    /[{}\p{N}]/u.test(rest) ||
    slots.length !== source.values.length ||
    measurements(line) !== measurements(source.text) ||
    slots.some((name, i) => name !== `{${i}}`)
  ) {
    return null;
  }

  const filled = fillSlots(line, source.values);

  return JSON.stringify(filled.match(numbers) ?? []) === JSON.stringify(source.values) &&
    filled !== text
    ? filled
    : null;
}

function supported(text: string, lines: string[]) {
  const facts = new Set(text.match(numbers));
  return lines.every((line) => (line.match(numbers) ?? []).every((value) => facts.has(value)));
}

export function proveForm({
  basis,
  content,
  form,
  text,
}: {
  basis: string;
  content: string | null;
  form: LensForm;
  text: string;
}): FormContent | null {
  if (!content || !basis.trim() || !text.includes(basis)) {
    return null;
  }

  const value = parseJsonOrNull(content);

  switch (form) {
    case "diagram":
      return diagram({ basis, text, value });
    case "explorable":
      return explore({ basis, text, value });
    case "table":
      return proveTable(value, text);
    case "workedSteps": {
      const result = stepsSchema.safeParse(value).data;
      return result && supported(text, result.steps) ? { form, ...result } : null;
    }
    case "code": {
      const result = codeSchema.safeParse(value).data;
      return result && text.includes(result.code) ? { form, ...result } : null;
    }
    case "scene": {
      const result = sceneSchema.safeParse(value).data;
      return result && supported(text, [result.scene]) ? { form, ...result } : null;
    }
    case "chart":
    case "timeline":
      return visual({ form, text, value });
    default:
      return form satisfies never;
  }
}

function diagram({
  basis,
  value,
  text,
}: {
  basis: string;
  value: unknown;
  text: string;
}): FormContent | null {
  const form = "diagram";
  const shapes = shapesSchema.safeParse(value).data ?? drawDisplacement(value, basis);

  if (!shapes || !drawShapes(shapes, {}) || shapes.items.some((item) => item.when)) {
    return null;
  }

  const labels = shapes.items.flatMap((item) => (item.kind === "text" ? [item.text] : []));
  return supported(text, [shapes.alt, ...labels]) ? { form, shapes } : null;
}

function explore({
  value,
  basis,
  text,
}: {
  value: unknown;
  basis: string;
  text: string;
}): FormContent | null {
  const form = "explorable";

  const model = validateExploreActivity({
    basis: [basis],
    fields: value,
    template: "formulaModel",
  });

  return model.ok &&
    model.content.template === "formulaModel" &&
    model.content.fields.shapes &&
    !basisProblem(model.content, [text])
    ? { explore: model.content, form }
    : null;
}

function visual({
  value,
  text,
  form,
}: {
  value: unknown;
  text: string;
  form: "chart" | "timeline";
}): FormContent | null {
  const written = writtenVisualSchema.safeParse(value).data;

  if (!written || written.kind !== form || "table" in written) {
    return null;
  }

  if (
    written.kind === "chart" &&
    written.series.some((series) => series.values.length !== written.categories.length)
  ) {
    return null;
  }

  const drawn = drawWrittenVisual({ tables: [], visual: written });

  const labels =
    written.kind === "chart"
      ? [
          written.title,
          written.categoryLabel,
          written.valueLabel,
          written.unit ?? "",
          String(written.axisStart ?? ""),
          ...written.categories,
          ...written.series.flatMap((series) => [series.name, ...series.values.map(String)]),
        ]
      : [
          written.title,
          ...written.events.flatMap((event) => [event.date, event.label, event.detail ?? ""]),
        ];

  return drawn.visual && drawn.problems.length === 0 && supported(text, labels)
    ? { form, visual: drawn.visual }
    : null;
}

function proveTable(value: unknown, text: string): FormContent | null {
  const table = tableSchema.safeParse(value).data;

  return table &&
    table.rows.every((row) => row.length === table.headings.length) &&
    supported(text, [...table.headings, ...table.rows.flat()])
    ? { form: "table", table }
    : null;
}
