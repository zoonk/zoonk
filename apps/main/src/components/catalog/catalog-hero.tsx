import { LineMarker } from "@zoonk/ui/components/line-marker";
import { MapIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

export const COURSE_HERO_CLASS = "grid grid-cols-1 gap-9 xl:items-start xl:gap-12";

export const COURSE_HERO_PAIR_CLASS = "xl:grid-cols-[minmax(0,1fr)_minmax(0,31rem)]";

export const COURSE_TITLE_CLASS = "text-headline";

export const HERO_LEAD_CLASS = "text-lead mt-4";

export const LESSON_LEAD_CLASS = "text-lead mt-3";

const PLAN_LINE_CLASS = "text-muted-foreground mt-4 flex gap-3 text-reading leading-snug";

type PlanStart = "chapter" | "exam" | "known";

export async function PlanLine({ start = "known" }: { start?: PlanStart }) {
  const t = await getExtracted();

  const lines: Record<PlanStart, string> = {
    chapter: t(
      "We build you a study plan for each day. It fits your time and starts at this chapter.",
    ),
    exam: t(
      "We build you a study plan for each day until your exam. It fits your time and starts from what you already know.",
    ),
    known: t(
      "We build you a study plan for each day. It fits your time and starts from what you already know.",
    ),
  };

  return <HeroLine icon={<MapIcon />}>{lines[start]}</HeroLine>;
}

/** A fact under a course's or lesson's lead, after its mark: every such line has one mark size and one text edge. */
export function HeroLine({ children, icon }: { children: React.ReactNode; icon: React.ReactNode }) {
  return (
    <p className={PLAN_LINE_CLASS}>
      <LineMarker aria-hidden="true" className="[&_svg]:size-4">
        {icon}
      </LineMarker>

      <span>{children}</span>
    </p>
  );
}
