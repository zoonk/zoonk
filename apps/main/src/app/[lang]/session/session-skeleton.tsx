"use client";

import { SESSION_BLOCK_PARAM, readSessionBlockParam } from "@/lib/session/session-block-param";
import { Stage, StageObject } from "@zoonk/learn/_components/stage";
import { QuestionSkeleton, TaskBody } from "@zoonk/learn/_components/task-layout";
import { SessionShell } from "@zoonk/learn/session/session-shell";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { SESSION_EXIT_HREF } from "./session-exit";

function UpNextSkeleton() {
  return (
    <Stage align="start" aria-busy="true">
      <StageObject>
        <Skeleton className="h-1 w-full" />
        <Skeleton className="absolute size-20 rounded-full" />
      </StageObject>
      <Skeleton className="row-start-4 mt-6 h-10 w-3/4 lg:mt-10" />
      <Skeleton className="row-start-5 mt-3 h-5 w-full lg:mt-4" />
    </Stage>
  );
}

function SessionBodySkeleton() {
  const search = useSearchParams();

  if (!readSessionBlockParam(search.get(SESSION_BLOCK_PARAM))) {
    return <UpNextSkeleton />;
  }

  return (
    <TaskBody aria-busy="true">
      <QuestionSkeleton />
    </TaskBody>
  );
}

export function SessionSkeleton() {
  return (
    <SessionShell exitHref={SESSION_EXIT_HREF}>
      <Suspense fallback={<UpNextSkeleton />}>
        <SessionBodySkeleton />
      </Suspense>
    </SessionShell>
  );
}
