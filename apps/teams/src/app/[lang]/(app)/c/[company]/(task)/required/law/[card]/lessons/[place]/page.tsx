import { checkTriedAnswerAction } from "@/components/try/try-actions";
import { getReadyLawPath } from "@/lib/required-paths";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
import { openTriedLesson } from "@zoonk/core/teams/try/try-lesson";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/law/[card]/lessons/[place]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Try it") };
}

/** One lesson of ours whole, as people take it, for whoever decides on giving it. Nothing is saved. */
async function Lesson({ params }: Pick<Props, "params">) {
  const [{ card, company, place }, locale] = await Promise.all([params, getAppLocale()]);
  const lessons = await listOurLessons({ cardId: card, locale });
  const lessonId = lessons?.[Number(place) - 1]?.id;
  const preview = lessonId ? await openTriedLesson(lessonId) : null;

  return (
    <LessonPreview
      check={checkTriedAnswerAction}
      exitHref={getReadyLawPath(company, card)}
      isHelp
      preview={preview ?? notFound()}
    />
  );
}

export default function LawLessonPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Lesson params={params} />
    </Suspense>
  );
}
