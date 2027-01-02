import { LessonNotFound, LessonSignIn } from "@/components/lesson/lesson-stops";
import { TeachClass } from "@/components/plan/teach-class";
import { readId } from "@/lib/read-query";
import { getPlanPath, getTeachPath } from "@/lib/school-paths";
import { getPlan } from "@zoonk/core/schools/teaching/get-plan";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/plans/[planId]/teach">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plan") };
}

async function Teach({ params }: Props) {
  const { planId } = await params;
  const sessionId = readId(planId);

  if (!sessionId) {
    return <LessonNotFound />;
  }

  const answer = await getPlan({ sessionId });

  if (answer.status === "signedOut") {
    return <LessonSignIn next={getTeachPath(sessionId)} />;
  }

  if (answer.status !== "ready") {
    return <LessonNotFound />;
  }

  const { content, item, seen, shared } = answer.data;

  if (!content || !shared) {
    return redirect({ href: getPlanPath(sessionId), locale: await getAppLocale() });
  }

  return (
    <TeachClass
      content={content}
      key={sessionId}
      language={shared.language}
      planVersionId={shared.id}
      seen={seen}
      title={item.title}
    />
  );
}

export default function TeachPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Teach {...props} />
    </Suspense>
  );
}
