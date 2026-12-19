import {
  type TeachingChangeView,
  type TutorFigureView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { TUTOR_CARD_WIDTH_CLASS } from "@zoonk/learn/conversation/tutor-cards";
import { ButtonSkeleton } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/**
 * In the laptop panel a drawing leaves the buddy's avatar indent (size-8 and gap-3) and, in a card,
 * the card's padding, so it gets the panel's whole width; the phone sheet keeps its layout.
 */
const DOCKED_WIDE_CLASS =
  "in-data-[slot=tutor-docked-conversation]:-ms-11 in-data-[slot=tutor-docked-conversation]:w-[calc(100%+2.75rem)]";

export const DOCKED_BLEED_CLASS = "in-data-[slot=tutor-docked-conversation]:-mx-4";

export const CARD_CLASS = cn(
  SURFACE_CLASS,
  TUTOR_CARD_WIDTH_CLASS,
  DOCKED_WIDE_CLASS,
  "focus-visible:ring-ring/50 flex flex-col gap-4 p-4 outline-none focus-visible:ring-[3px]",
);

export function TeachingDrawing({ form }: { form: TutorFigureView["form"] }) {
  const t = useExtracted();

  return (
    <div className="bg-muted/40 flex flex-col gap-3 rounded-xl p-4">
      <Skeleton className="h-4 w-1/3" />
      {form === "table" || form === "workedSteps" ? (
        <>
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-2/3" />
        </>
      ) : (
        <>
          <Skeleton className="h-18 w-1/2" />
          <Skeleton className="aspect-8/5 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </>
      )}
      <span className="sr-only">{t("Drawing it…")}</span>
    </div>
  );
}

export function PendingTeachingCard({
  change,
  figure,
}: {
  change: TeachingChangeView;
  figure: TutorFigureView | null;
}) {
  return (
    <div className={CARD_CLASS}>
      <Skeleton className="h-lh w-1/3 text-sm leading-snug" />
      <p className="text-sm">{change.text}</p>
      {change.status === "applied" ? (
        <ButtonSkeleton className="w-20 self-start" size="sm" variant="outline" />
      ) : (
        (change.canApply || figure?.status === "drawing") && <ButtonSkeleton className="w-full" />
      )}
      {figure && (
        <div className={DOCKED_BLEED_CLASS}>
          <TeachingDrawing form={figure.form} />
        </div>
      )}
    </div>
  );
}
