import { z } from "zod";
import {
  explanationSchema,
  idSchema,
  labelSchema,
  optionTextSchema,
  uniqueIdsSchema,
} from "../../steps/contract/content-schemas";
import { MAX_ANSWER_ITEMS } from "../answer-limits";
import { defineActivityTemplate } from "../define-activity-template";
import { combinations } from "./_utils/combinations";
import { duplicateIssues, issue } from "./_utils/template-helpers";

const card = z.strictObject({
  accepted: z.boolean(),
  citation: labelSchema.optional(),
  excludes: z.array(idSchema).optional(),
  id: idSchema,
  text: optionTextSchema,
  why: explanationSchema,
});

const slotsFields = z.strictObject({
  lead: optionTextSchema,
  slots: z
    .array(
      z.strictObject({
        cards: uniqueIdsSchema(card, { min: 2 }),
        initial: idSchema.optional(),
        label: labelSchema,
      }),
    )
    .min(1)
    .max(MAX_ANSWER_ITEMS),
});

type Slots = z.infer<typeof slotsFields>;

/** A run of three or more underscores in the lead is where a slot's card goes. */
const LEAD_BLANK = /_{3,}/u;

/**
 * The lead's text around its blanks, one more part than slots, so each pick sits in its blank;
 * null when the lead has no blank and the picks follow it.
 */
export function splitSlotsLead(lead: string, slotCount: number): string[] | null {
  const parts = lead.split(LEAD_BLANK);
  return parts.length === slotCount + 1 ? parts : null;
}

export function acceptsSlots({ slots }: Slots, ids: readonly string[]) {
  return (
    ids.length === slots.length &&
    slots.every((slot) => {
      const picked = slot.cards.filter((choice) => ids.includes(choice.id));
      const [choice] = picked;

      return (
        picked.length === 1 && choice?.accepted && !choice.excludes?.some((id) => ids.includes(id))
      );
    })
  );
}

function solutions(fields: Slots) {
  const choices = fields.slots.map((slot) =>
    slot.cards.filter((item) => item.accepted).map((item) => item.id),
  );

  return combinations(choices)?.filter((ids) => acceptsSlots(fields, ids)) ?? [];
}

export function closestSlots(fields: Slots, chosen: readonly string[]) {
  if (acceptsSlots(fields, chosen)) {
    return chosen;
  }

  const picked = new Set(chosen);
  let best: string[] = [];
  let kept = -1;

  for (const candidate of solutions(fields)) {
    const same = candidate.filter((id) => picked.has(id)).length;

    if (same > kept) {
      best = candidate;
      kept = same;
    }
  }

  return best;
}

function verifySlots(fields: Slots) {
  const cards = fields.slots.flatMap((slot) => slot.cards);
  const valid = solutions(fields);
  const usable = new Set(valid.flat());

  const blanks = fields.lead.split(LEAD_BLANK).length - 1;

  return [
    blanks > 0 &&
      blanks !== fields.slots.length &&
      issue(
        "inconsistentFields",
        "fields.lead",
        "Mark one ___ blank in the lead per slot, in slot order, or none",
      ),
    ...duplicateIssues(
      fields.slots.map((slot) => slot.label),
      "fields.slots",
      "Slot label",
    ),
    ...duplicateIssues(
      cards.map((item) => item.id),
      "fields.slots",
      "Card id",
    ),
    ...fields.slots.flatMap((slot) =>
      duplicateIssues(
        slot.cards.map((item) => item.text.trim()),
        "fields.slots",
        "Card",
      ),
    ),
    ...fields.slots.flatMap((slot) => {
      const elsewhere = new Set(
        cards.filter((item) => !slot.cards.includes(item)).map((item) => item.id),
      );

      return [
        slot.initial !== undefined &&
          !slot.cards.some((item) => item.id === slot.initial) &&
          issue("inconsistentFields", "fields.slots", "Prefill with a card in this slot"),
        slot.cards.some((item) => item.excludes?.some((id) => !elsewhere.has(id))) &&
          issue("inconsistentFields", "fields.slots", "Exclude only cards in other slots"),
      ].filter((item) => item !== false);
    }),
    (valid.length === 0 || cards.some((item) => item.accepted && !usable.has(item.id))) &&
      issue(
        "answerMismatch",
        "fields.slots",
        "Give each accepted card a compatible completion within 4096 combinations",
      ),
  ].filter((item) => item !== false);
}

export const slotsTemplate = defineActivityTemplate({
  checks: ["interaction"],
  description:
    "Build a sentence, argument or procedure from a lead and one card per slot. Mark where each slot's card goes in the lead with ___, one per slot in slot order, so the pick is read in place; without a blank the cards follow the lead. Give every card a unique id, accept every sound choice and use excludes for incompatible cards in other slots. Prefill an approach with initial. Leave a graded construction unfinished. Fills: lead, slot labels and cards with reasons.",
  expected: (fields) => {
    const [ids] = solutions(fields);
    return ids ? { ids, kind: "selection" } : null;
  },
  family: "make",
  fields: slotsFields,
  id: "slots",
  needsData: false,
  verify: verifySlots,
});
