import { countDecimalPlaces } from "@zoonk/utils/rounded-answer";
import { type ActivityStepContent } from "./activity-templates";
import { type FormulaModelFields } from "./templates/formula-model";

const WHOLE_TARGET_DIGITS = 2;
const MAX_PLACES = 20;

export function roundToPlaces(value: number, places: number): number {
  return Number(
    new Intl.NumberFormat("en", {
      maximumFractionDigits: Math.min(places, MAX_PLACES),
      useGrouping: false,
    }).format(value),
  );
}

export function modelHasReading(fields: FormulaModelFields, output?: string) {
  const id = output ?? fields.plot?.y ?? fields.outputs[0]?.id;

  return (
    !fields.setup &&
    !fields.outputs.find((item) => item.id === id)?.states &&
    !fields.variables.some((item) => item.control === "answer")
  );
}

export function readingPlaces(answer: number) {
  return Math.min(countDecimalPlaces(answer) || WHOLE_TARGET_DIGITS, MAX_PLACES);
}

export function controlPlaces(content: ActivityStepContent) {
  const { check } = content;

  if (
    check.kind !== "numeric" ||
    (content.template === "formulaModel" && !modelHasReading(content.fields, check.output))
  ) {
    return null;
  }

  return readingPlaces(check.answer);
}

export function controlReading(content: ActivityStepContent, value: number) {
  const places = controlPlaces(content);
  return places === null ? value : roundToPlaces(value, places);
}
