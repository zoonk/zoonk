import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { mistakePracticeInputSchema } from "@zoonk/core/mistakes/contract";
import { getMistakePractice } from "@zoonk/core/mistakes/get-mistake-practice";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { MainLearnProvider } from "../components/learn/main-learn-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { StoryHostView } from "../components/session/story-host-view";
import { type RouteProps } from "../i18n/route-props";
import { getQuestionTutorViewer } from "../lib/learn/tutor-viewer";
import { MistakePracticeClient } from "./practice-client";
import { PracticeSkeleton } from "./practice-skeleton";

export async function getMistakePracticeMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Practice mistakes") };
}

type Props = RouteProps;

function PracticeMain({ children }: { children: React.ReactNode }) {
  return <main className="bg-background flex min-h-dvh flex-col">{children}</main>;
}

function readParam(query: Awaited<Props["searchParams"]>, name: string): string | undefined {
  const value = query[name];
  return Array.isArray(value) ? value[0] : value;
}

/** One scope at a time: a day's block, a finished mock, a skill, or the whole notebook. */
function readScope(query: Awaited<Props["searchParams"]>) {
  const parsed = mistakePracticeInputSchema.safeParse({
    blockId: readParam(query, "blockId"),
    mockId: readParam(query, "mockId"),
    skillId: readParam(query, "skill"),
  });

  // A mock's result page names itself (`mockPage`), since a plan's mock's address isn't its id.
  const mockPage = uuidSchema().safeParse(readParam(query, "mockPage")).data;

  return parsed.success
    ? {
        blockId: parsed.data.blockId,
        mockId: parsed.data.mockId,
        mockPage: parsed.data.mockId && mockPage,
        skillId: parsed.data.skillId,
      }
    : {};
}

type PracticeScope = ReturnType<typeof readScope>;

function getPracticeHref({ blockId, mockId, mockPage, skillId }: PracticeScope) {
  return {
    pathname: "/mistakes/practice",
    query: {
      ...(blockId && { blockId }),
      ...(mockId && { mockId }),
      ...(mockPage && { mockPage }),
      ...(skillId && { skill: skillId }),
    },
  };
}

/** A run ends where it was opened from: Today for a day's block, a mock's result, or the notebook. */
function getBackHref({ blockId, mockPage }: PracticeScope): string {
  if (blockId) {
    return "/today";
  }

  return mockPage ? `/mock/${mockPage}` : "/mistakes";
}

async function PracticeBody({ searchParams }: Pick<Props, "searchParams">) {
  const [session, goal, query, tutor] = await Promise.all([
    getLearnerSession(),
    getCurrentGoal(),
    searchParams,
    getQuestionTutorViewer(),
  ]);

  const scope = readScope(query);
  // A mock's or a day's block's run follows its own goal, which may not be the current one.
  const goalId = scope.mockId || scope.blockId ? undefined : goal?.id;

  if (!session) {
    return <AuthGateScreen next={getPracticeHref(scope)} />;
  }

  const result = await getMistakePractice({
    blockId: scope.blockId,
    goalId,
    includeAllFormats: true,
    mockId: scope.mockId,
    resumePractice: true,
    skillId: scope.skillId,
  });

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  return (
    <PracticeMain>
      <DrawnMath content={result.practice}>
        <StoryHostView>
          <MistakePracticeClient
            backHref={getBackHref(scope)}
            doneHref={scope.blockId ? "/session" : undefined}
            goalId={goalId}
            practice={result.practice}
            progress={result.progress}
            roundId={result.roundId}
            scope={{ blockId: scope.blockId, mockId: scope.mockId, skillId: scope.skillId }}
            trueFalseLabels={result.trueFalseLabels}
            tutor={tutor}
          />
        </StoryHostView>
      </DrawnMath>
    </PracticeMain>
  );
}

export function MistakePracticePage({ searchParams }: Props) {
  return (
    <MainLearnProvider>
      <Suspense fallback={<PracticeSkeleton />}>
        <PracticeBody searchParams={searchParams} />
      </Suspense>
    </MainLearnProvider>
  );
}
