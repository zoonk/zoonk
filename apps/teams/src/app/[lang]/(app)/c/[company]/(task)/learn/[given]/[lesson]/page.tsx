import { LazyGivenLesson } from "@/components/lesson/lazy-given-lesson";
import { getGivenLesson } from "@/lib/my-learning";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/learn/[given]/[lesson]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson") };
}

async function Lesson({ params }: Pick<Props, "params">) {
  const { company, given: givenId, lesson: lessonId } = await params;
  const seen = await getGivenLesson({ company, givenId, lessonId });

  if (seen.status !== "ready") {
    notFound();
  }

  return (
    <DrawnMath content={seen.data.lesson}>
      <LazyGivenLesson company={company} {...seen.data} />
    </DrawnMath>
  );
}

export default function LessonPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Lesson params={params} />
    </Suspense>
  );
}
