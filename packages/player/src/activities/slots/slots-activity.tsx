"use client";

import { closestSlots, splitSlotsLead } from "@zoonk/core/library/activities/templates/slots";
import { AnswerOption, AnswerOptionGroup } from "@zoonk/learn/_components/answer-option";
import { type AnswerOptionResult } from "@zoonk/learn/_components/answer-tone";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { Fragment, useState } from "react";
import {
  ACTIVITY_EMPTY_CLASS,
  ActivityCanvas,
  ActivityCanvasLabel,
} from "../_components/activity-canvas";
import { type ActivityRendererProps } from "../activity-renderer";
import { type Slot, selectedCard } from "./selected-card";

type Props = ActivityRendererProps<"slots">;

function Blank({ text }: { text: string | undefined }) {
  return (
    <span className={cn("inline-block min-w-16 border-b font-medium", ACTIVITY_EMPTY_CLASS)}>
      {text ? <LessonRichText text={text} /> : "\u00A0"}
    </span>
  );
}

/** The lead with each slot's pick in its blank, or after the lead when it has none. */
function SlotsLead({ ids, lead, slots }: { ids: readonly string[]; lead: string; slots: Slot[] }) {
  const space = useSentenceSpace();
  const parts = splitSlotsLead(lead, slots.length);
  const picks = slots.map((slot) => selectedCard(slot, ids)?.text);

  if (parts) {
    return parts.map((part, index) => (
      // oxlint-disable-next-line react/no-array-index-key -- The lead's parts never move.
      <Fragment key={index}>
        <LessonRichText text={part} />
        {index < picks.length && <Blank text={picks[index]} />}
      </Fragment>
    ));
  }

  return (
    <>
      <LessonRichText text={lead} />
      {picks.map((pick, index) => (
        <Fragment key={slots[index]?.label}>
          {space}
          <Blank text={pick} />
        </Fragment>
      ))}
    </>
  );
}

export function SlotsActivity({
  answer,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: Props) {
  const { fields } = content;
  const { slots } = fields;
  const checked = phase === "checked";

  const solution =
    expected?.kind === "interaction" && expected.answer.kind === "selection"
      ? expected.answer.ids
      : [];

  const [partial, setPartial] = useState(() =>
    slots.map(
      (slot) =>
        slot.initial ?? (phase === "explore" ? selectedCard(slot, solution)?.id : undefined) ?? "",
    ),
  );

  const ids = answer?.kind === "selection" ? answer.ids : partial;
  const correction = checked ? closestSlots(fields, ids) : [];

  function choose(slot: Slot, id: string) {
    const next = slots.map((item) => (item === slot ? id : (selectedCard(item, ids)?.id ?? "")));
    setPartial(next);
    onAnswerChange(next.every(Boolean) ? { ids: next, kind: "selection" } : null);
  }

  function resultOf(id: string): AnswerOptionResult | null {
    if (!checked) {
      return null;
    }

    if (correction.includes(id)) {
      return "right";
    }

    return ids.includes(id) ? "wrong" : null;
  }

  return (
    <ActivityCanvas labelId={labelId} className="bg-transparent p-0">
      <div aria-live="polite" className="leading-loose">
        <SlotsLead ids={ids} lead={fields.lead} slots={slots} />
      </div>
      {slots.map((slot) => (
        <div key={slot.label} className="flex flex-col gap-1.5">
          <ActivityCanvasLabel>{slot.label}</ActivityCanvasLabel>
          <AnswerOptionGroup aria-label={slot.label}>
            {slot.cards.map((card) => (
              <AnswerOption
                disabled={checked}
                key={card.id}
                marker={null}
                onClick={() => choose(slot, card.id)}
                picked={ids.includes(card.id)}
                result={resultOf(card.id)}
              >
                <LessonRichText text={card.text} />
                {card.citation && (
                  <span className="text-muted-foreground block text-xs">{card.citation}</span>
                )}
              </AnswerOption>
            ))}
          </AnswerOptionGroup>
        </div>
      ))}
    </ActivityCanvas>
  );
}
