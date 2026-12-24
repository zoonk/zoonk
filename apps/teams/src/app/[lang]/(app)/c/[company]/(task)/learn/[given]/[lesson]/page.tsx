import { LazyGivenLesson } from "@/components/lesson/lazy-given-lesson";
import { getGivenLesson } from "@/lib/my-learning";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/learn/[given]/[lesson]">;

async function readLesson({ params }: Pick<Props, "params">) {
  const { company, given: givenId, lesson: lessonId } = await params;
  return { company, seen: await getGivenLesson({ company, givenId, lessonId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readLesson({ params })]);
  return { title: seen.status === "ready" ? seen.data.lesson.title : t("Lesson") };
}

async function Lesson({ params }: Pick<Props, "params">) {
  const { company, seen } = await readLesson({ params });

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
