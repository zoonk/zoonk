"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { CourseCompleteSuggestion } from "../journey/course-certificate";
import { StudyNextSuggestion } from "../journey/study-next";
import { RequestScope } from "./layout-shared";
import { usePlanScreen } from "./plan-context";
import { ExamChoiceSuggestion } from "./plan-exam-choices";
import {
  PlanSuggestionContext,
  type PlanSuggestionHost,
  type SlotItem,
  SlotPager,
  type SlotResult,
  usePlanSuggestionSlot,
} from "./plan-suggestion-context";

const RESULT_MS = 8000;

const SLOT_DATA = "plan-suggestion";

function isLearnerOnSlot(): boolean {
  return [...document.querySelectorAll(`[data-slot="${SLOT_DATA}"]`)].some(
    (slot) => slot.contains(document.activeElement) || slot.matches(":hover"),
  );
}

function usePlanSuggestions({ certificates }: PlanSuggestionHost): SlotItem[] {
  const { plan } = usePlanScreen();
  const finished = plan.state === "finished";
  const claimable = Boolean(certificates?.unclaimed.length);

  const items: (SlotItem | false)[] = [
    !finished && claimable && { key: "courseComplete", kind: "courseComplete" },
    ...plan.examChoices
      .filter((choice) => choice.subjects.length === 0)
      .map((choice): SlotItem => ({ choice, key: `choice:${choice.group}`, kind: "choice" })),
    finished && { key: "finished", kind: "finished" },
  ];

  return items.filter((item) => item !== false);
}

/** The slot shows twice (a line under 72rem, a panel from it), so both read this one state. */
export function PlanSuggestionProvider({
  children,
  host,
}: {
  children: React.ReactNode;
  host: PlanSuggestionHost;
}) {
  const items = usePlanSuggestions(host);
  const [position, setPosition] = useState(0);
  const [result, setResult] = useState<SlotResult | null>(null);
  const index = Math.min(position, Math.max(0, items.length - 1));

  // The result stays a moment with its Undo, longer while focus or the pointer is on it.
  useEffect(() => {
    if (!result) {
      return;
    }

    let timer: ReturnType<typeof setTimeout>;

    const settle = () => {
      if (isLearnerOnSlot()) {
        timer = setTimeout(settle, RESULT_MS);
        return;
      }

      setResult(null);
    };

    timer = setTimeout(settle, RESULT_MS);
    return () => clearTimeout(timer);
  }, [result]);

  return (
    <PlanSuggestionContext
      value={{
        count: items.length,
        host,
        index,
        items,
        result,
        setResult,
        showNext: () => setPosition((index + 1) % items.length),
      }}
    >
      {children}
    </PlanSuggestionContext>
  );
}

function SlotSuggestion({ item }: { item: SlotItem }) {
  const { host } = usePlanSuggestionSlot();

  switch (item.kind) {
    case "choice":
      return <ExamChoiceSuggestion item={item} />;
    case "courseComplete":
      return (
        host.certificates && (
          <CourseCompleteSuggestion
            onClaim={host.certificates.onClaim}
            unclaimed={host.certificates.unclaimed}
          />
        )
      );
    case "finished":
      return <StudyNextSuggestion {...host} />;
    default:
      return item satisfies never;
  }
}

export function PlanSuggestionSlot({ className }: { className?: string }) {
  const t = useExtracted();
  const { index, items, result } = usePlanSuggestionSlot();
  const item = result?.item ?? items[index];

  if (!item) {
    return null;
  }

  return (
    <div
      aria-label={t("Plan suggestion")}
      className={cn(
        "min-[72rem]:bg-card min-[72rem]:text-card-foreground min-[72rem]:ring-border min-[72rem]:rounded-xl min-[72rem]:ring-1 min-[72rem]:ring-inset",
        className,
      )}
      data-slot={SLOT_DATA}
      role="group"
    >
      {/* The panel's pager heads it, so paging never moves it under the pointer. */}
      <SlotPager className="hidden min-[72rem]:mx-3.5 min-[72rem]:mt-2.5 min-[72rem]:flex" />
      <RequestScope key={item.key} name={item.key}>
        <SlotSuggestion item={item} />
      </RequestScope>
      <SlotPager className="mt-1 min-[72rem]:hidden" />
    </div>
  );
}
