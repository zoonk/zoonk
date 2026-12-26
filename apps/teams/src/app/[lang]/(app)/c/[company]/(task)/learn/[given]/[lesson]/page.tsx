import { LazyGivenLesson } from "@/components/lesson/lazy-given-lesson";
import { LessonToCome } from "@/components/lesson/lesson-to-come";
import { getGivenLesson, getLessonToCome } from "@/lib/my-learning";
import { missing } from "@/lib/ready-or-missing";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/learn/[given]/[lesson]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson") };
}

/** Theirs, and one nobody wrote yet. Any other isn't there. */
async function ToCome({
  company,
  givenId,
  lessonId,
}: {
  company: string;
  givenId: string;
  lessonId: string;
}) {
  const lesson = await getLessonToCome({ company, givenId, lessonId });

  if (lesson.status !== "ready" || lesson.data.isWritten) {
    return missing();
  }

  return (
    <LessonToCome company={company} givenId={givenId} lesson={lesson.data} lessonId={lessonId} />
  );
}

async function Lesson({ params }: Pick<Props, "params">) {
  const { company, given: givenId, lesson: lessonId } = await params;
  const seen = await getGivenLesson({ company, givenId, lessonId });

  if (seen.status !== "ready") {
    return <ToCome company={company} givenId={givenId} lessonId={lessonId} />;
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
