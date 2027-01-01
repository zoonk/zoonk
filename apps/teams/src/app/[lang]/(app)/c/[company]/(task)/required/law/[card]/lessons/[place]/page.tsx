import { checkTriedAnswerAction } from "@/components/try/try-actions";
import { missing } from "@/lib/ready-or-missing";
import { getLawLessonExit } from "@/lib/required-paths";
import { readOurCourse } from "@zoonk/core/teams/required/read-our-course";
import { openTriedLesson } from "@zoonk/core/teams/try/try-lesson";
import { LessonPreview } from "@zoonk/editor/preview/lesson-preview";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/law/[card]/lessons/[place]">;

// copied-on-purpose: Next reads a page's title and first look from its own file.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Try it") };
}

async function Lesson({ params, searchParams }: Props) {
  const [{ card, company, place }, query, locale] = await Promise.all([
    params,
    searchParams,
    getAppLocale(),
  ]);

  const ours = await readOurCourse({ cardId: card, locale });
  const lessonId = ours?.lessons[Number(place) - 1]?.id;
  const preview = lessonId ? await openTriedLesson(lessonId) : null;

  return (
    <LessonPreview
      check={checkTriedAnswerAction}
      exitHref={getLawLessonExit({ cardId: card, company }, query)}
      isHelp
      preview={preview ?? (await missing())}
    />
  );
}

export default function LawLessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Lesson {...props} />
    </Suspense>
  );
}
