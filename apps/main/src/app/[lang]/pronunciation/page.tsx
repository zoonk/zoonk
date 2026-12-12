import { AuthGateScreen } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { StoryHostView } from "@/components/session/story-host-view";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getPronunciationReviews } from "@zoonk/core/language/pronunciation/get-pronunciation-reviews";
import { TaskHeaderTitle } from "@zoonk/learn/_components/task-header";
import { PronunciationRoundEnd } from "@zoonk/learn/language/pronunciation/pronunciation-round-end";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { PronunciationClient } from "./pronunciation-client";

type Props = PageProps<"/[lang]/pronunciation">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Say it again") };
}

async function PronunciationSkeleton() {
  const t = await getExtracted();

  return (
    <MainLearnProvider>
      <TaskFrame
        exitHref="/today"
        exitToApp
        footer={<Skeleton className="h-11 w-full rounded-lg lg:w-44" />}
        headerTitle={<TaskHeaderTitle title={t("Say it again")} />}
        progress={{ bar: <Skeleton className="h-1 w-full rounded-xs" /> }}
      >
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 w-3/4 rounded-lg" />
          <Skeleton className="h-5 w-32 rounded-sm" />
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24 rounded-lg" />
            <Skeleton className="h-9 w-24 rounded-lg" />
          </div>
        </div>
      </TaskFrame>
    </MainLearnProvider>
  );
}

async function PronunciationContent({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;
  const { goal } = query;
  const goalId = typeof goal === "string" && isUuid(goal) ? goal : undefined;

  const [result, buddy] = await Promise.all([
    getPronunciationReviews({ goalId }),
    getLearnerBuddy(),
  ]);

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={{ pathname: "/pronunciation", query }} />;
  }

  if (result.status === "notFound") {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  return (
    <MainLearnProvider>
      <StoryHostView>
        {result.status === "ready" ? (
          <PronunciationClient buddy={buddy} reviews={result.reviews} />
        ) : (
          <PronunciationRoundEnd buddy={buddy} exitHref="/today" nextDay={null} result={null} />
        )}
      </StoryHostView>
    </MainLearnProvider>
  );
}

export default function PronunciationPage(props: Props) {
  return (
    <Suspense fallback={<PronunciationSkeleton />}>
      <PronunciationContent {...props} />
    </Suspense>
  );
}
