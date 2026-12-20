"use client";

import { valenceOf } from "@zoonk/core/library/activities/templates/_utils/chemistry";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Trash, Undo2 } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_BOX_CLASS, ACTIVITY_PRESS_CLASS } from "../_components/activity-canvas";
import { elementStyle } from "./element-style";
import { useElementName } from "./use-element-name";

function ElementSwatch({ element }: { element: string }) {
  const style = elementStyle(element);

  return (
    <svg aria-hidden="true" className="size-7 shrink-0" viewBox="0 0 28 28">
      <circle
        className={cn(style.fill, "stroke-foreground/25")}
        cx={14}
        cy={14}
        r={13}
        strokeWidth={1}
      />
      <text
        className={cn(style.text, "font-semibold")}
        dominantBaseline="central"
        fontSize={12}
        textAnchor="middle"
        x={14}
        y={14}
      >
        {element}
      </text>
    </svg>
  );
}

/** A checked build keeps its elements and tools where they were, out of reach. */
const LOCKED_CLASS = "opacity-60";

export function MoleculeElements({
  canAdd,
  elements,
  isLocked,
  onAdd,
  selectedName,
}: {
  canAdd: boolean;
  elements: readonly string[];
  isLocked: boolean;
  onAdd: (element: string) => void;
  selectedName: string | null;
}) {
  const t = useExtracted();
  const nameOf = useElementName();

  return (
    <div
      className={cn(
        "flex flex-wrap gap-2",
        isLocked && LOCKED_CLASS,
      )}
      inert={isLocked}
    >
      {elements.map((element) => (
        <button
          className={cn(
            ACTIVITY_BOX_CLASS,
            ACTIVITY_PRESS_CLASS,
            "hover:bg-accent flex items-center gap-2 px-2 disabled:opacity-50",
          )}
          disabled={!canAdd}
          key={element}
          onClick={() => onAdd(element)}
          type="button"
        >
          <span className="sr-only">
            {selectedName
              ? t("Add {element} bonded to {atom}", {
                  atom: selectedName,
                  element: nameOf(element),
                })
              : t("Add {element}", { element: nameOf(element) })}
          </span>
          <ElementSwatch element={element} />
          <span className="text-muted-foreground text-compact whitespace-nowrap">
            {t("{count, plural, one {# bond} other {# bonds}}", { count: valenceOf(element) })}
          </span>
        </button>
      ))}
    </div>
  );
}

export function MoleculeTools({
  canUndo,
  isLocked,
  onRemove,
  onUndo,
  selectedName,
}: {
  canUndo: boolean;
  isLocked: boolean;
  onRemove: () => void;
  onUndo: () => void;
  selectedName: string | null;
}) {
  const t = useExtracted();

  return (
    <div className={cn("flex shrink-0 gap-2", isLocked && LOCKED_CLASS)} inert={isLocked}>
      <Button
        aria-label={t("Undo")}
        disabled={!canUndo}
        onClick={onUndo}
        size="icon-lg"
        variant="outline"
      >
        <Undo2 aria-hidden="true" />
      </Button>

      <Button
        aria-label={
          selectedName
            ? t("Remove {atom}", { atom: selectedName })
            : t({
                description:
                  "[activity-remove] Button that removes the atom the learner selected from the molecule.",
                id: "removeSelectedAtom",
                message: "Remove",
              })
        }
        disabled={!selectedName}
        onClick={onRemove}
        size="icon-lg"
        variant="outline"
      >
        <Trash aria-hidden="true" />
      </Button>
    </div>
  );
}
