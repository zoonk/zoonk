import { getLessonPlayerPath } from "@/lib/public/public-hrefs";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { type TryLessonPick } from "@zoonk/core/catalog/try-lesson";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { cn } from "@zoonk/ui/lib/utils";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { FirstQuestion } from "./first-question";
import { ScrollToAnchor } from "./scroll-to-anchor";

/** Unique in the document, since the router may keep a visited page beside the open one. */
export function getTryLessonId(scopeId: string): string {
  return `try-lesson-${scopeId}`;
}

export async function TryLesson({
  className,
  id,
  locale,
  origin,
  pick,
}: {
  className?: string;
  id: string;
  locale: SupportedLocale;
  origin: string;
  pick: TryLessonPick;
}) {
  const t = await getExtracted();
  const minutesText = await getMinutesFormatter();
  const titleId = `${id}-title`;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(SURFACE_CLASS, "flex scroll-mt-24 flex-col p-5 sm:p-7", className)}
      id={id}
    >
      <ScrollToAnchor id={id} />

      <Eyebrow id={titleId}>
        {t("Try a lesson · free · {time}", { time: minutesText(pick.minutes) })}
      </Eyebrow>

      <FirstQuestion
        lessonId={pick.lessonId}
        minutes={pick.minutes}
        origin={`${origin}#${id}`}
        playerPath={getLessonPlayerPath({ lessonId: pick.lessonId, locale })}
        screen={pick.screen}
        secondary
      />
    </section>
  );
}
