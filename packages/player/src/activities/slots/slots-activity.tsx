"use client";

import { closestSlots } from "@zoonk/core/library/activities/templates/slots";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";
import {
  ACTIVITY_EMPTY_CLASS,
  ActivityCanvas,
  ActivityCanvasLabel,
} from "../_components/activity-canvas";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { type ActivityRendererProps } from "../activity-renderer";
import { type Slot, selectedCard } from "./selected-card";

type Props = ActivityRendererProps<"slots">;

export function SlotsActivity({
  answer,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: Props) {
  const space = useSentenceSpace();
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

  return (
    <ActivityCanvas labelId={labelId} className="bg-transparent p-0">
      <div aria-live="polite" className="leading-loose">
        <LessonRichText text={fields.lead} />
        {space}
        {slots.map((slot) => (
          <span
            className={cn("me-2 inline-block min-w-16 border-b font-medium", ACTIVITY_EMPTY_CLASS)}
            key={slot.label}
          >
            {selectedCard(slot, ids)?.text ?? "\u00A0"}
          </span>
        ))}
      </div>
      {slots.map((slot) => (
        <div key={slot.label} className="flex flex-col gap-1.5">
          <ActivityCanvasLabel>{slot.label}</ActivityCanvasLabel>
          <ActivitySelectGrid columns={1} label={slot.label}>
            {slot.cards.map((card) => {
              const picked = ids.includes(card.id);
              const right = correction.includes(card.id);
              const mark = right ? "correct" : "incorrect";

              return (
                <ActivitySelectGridItem
                  key={card.id}
                  className="justify-start text-left font-medium"
                  reserveMarker
                  isSelected={picked}
                  disabled={checked}
                  onToggle={() => choose(slot, card.id)}
                  resultState={checked && (right || picked) ? mark : null}
                >
                  {card.text}
                  {card.citation && (
                    <span className="text-muted-foreground block text-xs">{card.citation}</span>
                  )}
                </ActivitySelectGridItem>
              );
            })}
          </ActivitySelectGrid>
        </div>
      ))}
    </ActivityCanvas>
  );
}
