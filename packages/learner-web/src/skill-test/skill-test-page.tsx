import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { getSkillTest } from "@zoonk/core/skill-tests/sitting";
import { getCurrentUser } from "@zoonk/core/users/current-user";
import { QuestionSkeleton, TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { LearnerProvider } from "../components/learn/learner-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { StoryHostView } from "../components/session/story-host-view";
import { type RouteProps } from "../i18n/route-props";
import { SkillTestClient } from "./skill-test-client";

type Props = RouteProps<"skillTestId">;

async function SittingBody({ params }: Props) {
  const { skillTestId } = await params;

  const [read, user, goal] = await Promise.all([
    getSkillTest(skillTestId),
    getCurrentUser(),
    getCurrentGoal(),
  ]);

  if (!user || read.status === "unauthorized") {
    return <AuthGateScreen next={`/skill-test/${skillTestId}`} />;
  }

  if (read.status !== "ready") {
    return <TaskNotFound />;
  }

  const { sitting } = read;

  return (
    <DrawnMath content={sitting.next}>
      <StoryHostView>
        <SkillTestClient
          currentGoalId={goal?.id ?? null}
          exitHref="/page"
          initial={sitting}
          key={sitting.id}
          person={{ image: user.image ?? null, name: user.name }}
        />
      </StoryHostView>
    </DrawnMath>
  );
}

function SittingSkeleton() {
  return (
    <TaskSkeleton
      actions={<Skeleton className="h-11 w-36 shrink-0 rounded-lg" />}
      menu
      progress
      title={<Skeleton className="h-8 w-20" />}
    >
      <QuestionSkeleton />
    </TaskSkeleton>
  );
}

export function SkillTestPage(props: Props) {
  return (
    <Suspense fallback={<SittingSkeleton />}>
      <LearnerProvider>
        <SittingBody {...props} />
      </LearnerProvider>
    </Suspense>
  );
}
