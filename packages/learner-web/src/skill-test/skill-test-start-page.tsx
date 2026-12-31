import { listSkillTests } from "@zoonk/core/skill-tests/levels";
import { skillTestQuerySchema } from "@zoonk/core/skill-tests/skill-test-contract";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { LearnerProvider } from "../components/learn/learner-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { readSkillTestQuery } from "../lib/skill-test/skill-test-href";
import { SkillTestStartClient } from "./skill-test-start-client";

async function StartBody({ searchParams }: RouteProps) {
  const [language, params] = await Promise.all([lang(), searchParams]);

  const { courseId, generationId, level, profileSkillId, targetLanguage } =
    readSkillTestQuery(params);

  const query = skillTestQuerySchema.safeParse({ courseId, language, targetLanguage });

  if (!query.success) {
    return <TaskNotFound />;
  }

  const tests = await listSkillTests(query.data);

  if (!tests) {
    const next = new URLSearchParams(
      Object.entries(params).flatMap(([key, value]) =>
        typeof value === "string" ? [[key, value]] : [],
      ),
    );

    return <AuthGateScreen next={{ pathname: "/skill-test", query: Object.fromEntries(next) }} />;
  }

  const option = tests.options.find(
    ({ target }) => (target.kind === "course" ? target.courseLevel : target.level) === level,
  );

  if (!option) {
    return <TaskNotFound />;
  }

  // One whose clock is running has nothing left to choose, and one to try again later has what to learn first.
  const sittingId = option.openId ?? option.failedId;

  if (sittingId) {
    redirect({ href: `/skill-test/${sittingId}`, locale: language });
  }

  return (
    <LearnerProvider>
      <SkillTestStartClient
        access={tests.access}
        exitHref="/page"
        generationId={generationId}
        moreTime={tests.moreTime}
        option={option}
        profileSkillId={isUuid(profileSkillId) ? profileSkillId : undefined}
        rules={tests.passRules}
      />
    </LearnerProvider>
  );
}

function StartSkeleton() {
  return (
    <TaskSkeleton actions={<Skeleton className="h-11 w-full rounded-lg lg:w-40" />}>
      <div className="flex flex-col gap-8 pt-4 lg:pt-10">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-6 w-72" />
        </div>
        <Skeleton className="h-18 w-44" />
        <Skeleton className="h-24 w-full" />
      </div>
    </TaskSkeleton>
  );
}

export function SkillTestStartPage(props: RouteProps) {
  return (
    <Suspense fallback={<StartSkeleton />}>
      <StartBody {...props} />
    </Suspense>
  );
}
