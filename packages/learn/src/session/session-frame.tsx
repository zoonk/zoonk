"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { getTaskAsideRootProps } from "../_components/task-layout";
import { type TaskFrameAside, TaskFrameAsidePanel } from "../shell/task-frame";

export function SessionFrame({
  aside,
  children,
}: {
  aside: TaskFrameAside | null;
  children: React.ReactNode;
}) {
  const root = aside && getTaskAsideRootProps({ width: aside.width });

  return (
    <div
      className={cn("flex flex-1 flex-col", root?.className)}
      data-aside={root?.["data-aside"]}
      data-slot="session-frame"
    >
      {children}

      {aside && <TaskFrameAsidePanel aside={aside} />}
    </div>
  );
}
