import { parseJsonOrNull } from "@zoonk/utils/json";
import { type FormContent, sceneSchema, stepsSchema, tableSchema } from "./contract";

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
  form: "table" | "workedSteps" | "scene";
  text: string;
}): FormContent | null {
  if (!content || !basis.trim() || !text.includes(basis)) {
    return null;
  }

  const value = parseJsonOrNull(content);

  switch (form) {
    case "table":
      return proveTable(value, text);
    case "workedSteps": {
      const result = stepsSchema.safeParse(value).data;
      return result && supported(text, result.steps) ? { form, ...result } : null;
    }
    case "scene": {
      const result = sceneSchema.safeParse(value).data;
      return result && supported(text, [result.scene]) ? { form, ...result } : null;
    }
    default:
      return form satisfies never;
  }
}

function proveTable(value: unknown, text: string): FormContent | null {
  const table = tableSchema.safeParse(value).data;

  return table &&
    table.rows.every((row) => row.length === table.headings.length) &&
    supported(text, [...table.headings, ...table.rows.flat()])
    ? { form: "table", table }
    : null;
}
