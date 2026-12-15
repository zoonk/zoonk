"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use } from "react";
import { SuggestionAction, SuggestionContent } from "../_components/suggestion";
import { type PlanCertificates } from "../journey/course-certificate";
import { UndoRefusedNote } from "./undo-refused-note";
import { useUndoChange } from "./use-undo-change";

export type SlotItem =
  | { choice: ExamChoiceView; key: string; kind: "choice" }
  | { key: string; kind: "courseComplete" | "finished" };

export type SlotResult = { change: PathChangeView | null; item: SlotItem; text: string };

export type PlanEnd = {
  certificates: PlanCertificates | null;
  /** Starts the finished goal's next level, or opens the goal that already did. False when it couldn't. */
  startNextLevel: () => Promise<boolean>;
};

export type PlanSuggestionHost = PlanEnd & {
  courseHref: (course: { brandSlug: string; courseSlug: string }) => string;
};

type SlotValue = {
  count: number;
  host: PlanSuggestionHost;
  index: number;
  items: SlotItem[];
  showNext: () => void;
  result: SlotResult | null;
  setResult: (result: SlotResult | null) => void;
};

export const PlanSuggestionContext = createContext<SlotValue | null>(null);

export function usePlanSuggestionSlot(): SlotValue {
  const value = use(PlanSuggestionContext);

  if (!value) {
    throw new Error("The Plan's suggestions must be used within PlanSuggestionProvider");
  }

  return value;
}

export function useSlotAnswer(item: Pick<SlotItem, "key">): SlotResult | null {
  const { result } = usePlanSuggestionSlot();
  return result?.item.key === item.key ? result : null;
}

/** Lives outside the keyed suggestion on every width, so bringing up the next keeps keyboard focus. */
export function SlotPager({ className }: { className?: string }) {
  const t = useExtracted();
  const { count, result, showNext } = usePlanSuggestionSlot();

  if (count < 2) {
    return null;
  }

  return (
    <div
      className={cn("-my-1 flex items-center justify-end", result && "invisible", className)}
      data-slot="suggestion-pager"
    >
      <Button
        className="text-muted-foreground"
        edge="end"
        onClick={showNext}
        size="sm"
        variant="ghost"
      >
        {t("{count, plural, one {# more} other {# more}}", { count: count - 1 })}
        <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
      </Button>
    </div>
  );
}

export function SlotContent({
  children,
  everyWidth,
}: {
  children: React.ReactNode;
  everyWidth?: boolean;
}) {
  return (
    <SuggestionContent
      className="min-[72rem]:bg-transparent min-[72rem]:ring-0"
      everyWidth={everyWidth}
    >
      {children}
    </SuggestionContent>
  );
}

export function SlotUndo({ item }: { item: SlotItem }) {
  const t = useExtracted();
  const { setResult } = usePlanSuggestionSlot();
  const change = useSlotAnswer(item)?.change ?? null;

  const { isPending, refused, undo } = useUndoChange({
    change: { id: change?.id ?? "" },
    onUndone: () => setResult(null),
  });

  if (!change?.canUndo) {
    return null;
  }

  if (refused) {
    return <UndoRefusedNote />;
  }

  return (
    <SuggestionAction
      onClick={undo}
      busy={isPending}
      icon={<Undo2Icon aria-hidden="true" />}
      variant="outline"
    >
      {t("Undo")}
    </SuggestionAction>
  );
}
