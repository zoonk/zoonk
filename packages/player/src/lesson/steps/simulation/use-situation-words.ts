"use client";

import {
  fillSituationText,
  formatSituationReading,
  formatSituationValue,
  getSituationUnit,
} from "@zoonk/core/library/simulations/situation-readings";
import { type SituationSnapshot } from "@zoonk/core/library/simulations/situation-run";
import {
  type Situation,
  type SituationFactValues,
  type SituationUnit,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { useLessonPlayerConfig } from "../../lesson-player-context";
import { type LedgerBar } from "./situation-ledger";

/** Numbers and words of a situation in the lesson's language, every number filled by code. */
export function useSituationWords(situation: Situation) {
  const locale = useLessonPlayerConfig().lesson.language;

  function bar(unit: SituationUnit, value: number): string {
    const amount = unit.kind === "money" ? value / 10 ** unit.minorDigits : value;
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(amount);
  }

  return {
    factBars(factId: string, facts?: SituationFactValues): LedgerBar[] {
      const fact = situation.facts.find((item) => item.id === factId);
      const value = facts?.[factId] ?? fact?.value ?? 0;

      return situation.turns.map((turn, index) => {
        const at = typeof value === "number" ? value : (value[index] ?? 0);
        return { label: turn.label, text: fact ? bar(fact.unit, at) : "", value: at };
      });
    },
    fill(text: string, state: SituationSnapshot, turn: number | null, facts?: SituationFactValues) {
      return fillSituationText({ facts, locale, situation, state, text, turn });
    },
    quantityBars(quantityId: string, state: SituationSnapshot): LedgerBar[] {
      const unit = getSituationUnit(situation, quantityId);

      const reading = situation.readings.find(
        (item) => item.quantity === quantityId && item.negative,
      );

      return state.trace.map((turn) => {
        const value = turn.values[quantityId] ?? 0;

        const text =
          value < 0 && reading
            ? formatSituationReading(situation, reading, value, locale)
            : bar(unit, value);

        return { label: situation.turns[turn.turn]?.label ?? "", text, value };
      });
    },
    reading(readingId: string, state: SituationSnapshot): { label: string; text: string } | null {
      const reading = situation.readings.find((item) => item.id === readingId);
      const values = reading?.turn === undefined ? state.values : state.trace[reading.turn]?.values;
      const value = reading ? values?.[reading.quantity] : undefined;

      return reading && value !== undefined
        ? { label: reading.label, text: formatSituationReading(situation, reading, value, locale) }
        : null;
    },
    value(unit: SituationUnit, value: number): string {
      return formatSituationValue(unit, value, locale);
    },
  };
}
