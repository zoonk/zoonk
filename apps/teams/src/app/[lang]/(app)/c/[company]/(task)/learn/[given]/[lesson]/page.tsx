import { LazyGivenLesson } from "@/components/lesson/lazy-given-lesson";
import { LessonToCome } from "@/components/lesson/lesson-to-come";
import { getGivenCourse, getGivenLesson } from "@/lib/my-learning";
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
  const course = await getGivenCourse({ company, givenId });

  const lesson =
    course.status === "ready" ? course.data.lessons.find(({ id }) => id === lessonId) : null;

  if (course.status !== "ready" || !lesson || lesson.isWritten) {
    return missing();
  }

  return (
    <LessonToCome
      canAsk={!lesson.isCheck}
      company={company}
      courseTitle={course.data.title}
      givenId={givenId}
      isGoing={lesson.isGoing}
      lessonId={lessonId}
      title={lesson.title}
    />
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
