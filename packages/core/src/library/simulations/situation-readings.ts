import {
  type Situation,
  type SituationFactValues,
  type SituationReading,
  type SituationUnit,
} from "../steps/contract/simulation-content";
import { SITUATION_MARGIN, type SituationSnapshot } from "./situation-run";

/** A reading's value after its turn (or at the end); null when the run didn't get there. */
export function readSituationValue(
  situation: Situation,
  state: SituationSnapshot,
  readingId: string,
): number | null {
  const reading = situation.readings.find((item) => item.id === readingId);

  if (!reading) {
    return null;
  }

  const values = reading.turn === undefined ? state.values : state.trace[reading.turn]?.values;
  return values?.[reading.quantity] ?? null;
}

/** Whole units match exactly; a measure matches within the margin, never by equality. */
export function sameSituationValue(left: number, right: number): boolean {
  if (Number.isInteger(left) && Number.isInteger(right)) {
    return left === right;
  }

  return Math.abs(left - right) <= SITUATION_MARGIN * Math.max(1, Math.abs(left), Math.abs(right));
}

export function getSituationUnit(situation: Situation, quantityId: string): SituationUnit {
  return situation.quantities.find((item) => item.id === quantityId)?.unit ?? { kind: "count" };
}

/** "R$ 30", "12", "2.1 eV": what a value reads in the learner's language. */
export function formatSituationValue(unit: SituationUnit, value: number, locale: string): string {
  switch (unit.kind) {
    case "money": {
      const amount = value / 10 ** unit.minorDigits;
      const whole = Number.isInteger(amount);

      return new Intl.NumberFormat(locale, {
        currency: unit.currency,
        maximumFractionDigits: whole ? 0 : unit.minorDigits,
        minimumFractionDigits: whole ? 0 : unit.minorDigits,
        style: "currency",
      }).format(amount);
    }
    case "count":
      return new Intl.NumberFormat(locale).format(value);
    case "measure": {
      const number = new Intl.NumberFormat(locale, { maximumFractionDigits: unit.decimals }).format(
        value,
      );

      return unit.symbol ? `${number}\u00A0${unit.symbol}` : number;
    }
    default:
      return unit satisfies never;
  }
}

/** A reading as a learner reads it: "falta R$ 30" below zero when the situation words it so. */
export function formatSituationReading(
  situation: Situation,
  reading: SituationReading,
  value: number,
  locale: string,
): string {
  const unit = getSituationUnit(situation, reading.quantity);

  if (value < 0 && reading.negative) {
    return reading.negative.replace("{value}", formatSituationValue(unit, -value, locale));
  }

  return formatSituationValue(unit, value, locale);
}

function capitalizeFirst(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/**
 * An outcome's words with the run's numbers: `{turn}` is the turn it happened, `{name}` a quantity
 * or fact as it stood after that turn. Code fills every number, so the words can't drift from it.
 */
export function fillSituationText({
  facts,
  locale,
  situation,
  state,
  text,
  turn,
}: {
  facts?: SituationFactValues;
  locale: string;
  situation: Situation;
  state: SituationSnapshot;
  text: string;
  turn: number | null;
}): string {
  const at = turn ?? situation.turns.length - 1;
  const values = turn === null ? state.values : (state.trace[at]?.values ?? state.values);

  const filled = text.replaceAll(/\{(?<name>[A-Za-z_]\w*)\}/gu, (whole, name: string) => {
    if (name === "turn") {
      return situation.turns[at]?.name ?? whole;
    }

    const quantity = situation.quantities.find((item) => item.id === name);

    if (quantity) {
      return formatSituationValue(quantity.unit, values[name] ?? 0, locale);
    }

    const fact = situation.facts.find((item) => item.id === name);
    const value = fact ? (facts?.[name] ?? fact.value) : undefined;

    if (!fact || value === undefined) {
      return whole;
    }

    return formatSituationValue(
      fact.unit,
      typeof value === "number" ? value : (value[at] ?? 0),
      locale,
    );
  });

  return capitalizeFirst(filled, locale);
}
