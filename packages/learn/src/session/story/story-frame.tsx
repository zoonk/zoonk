"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { TaskClose } from "../../_components/task-close";
import { TaskHeader, TaskHeaderBar, TaskHeaderSide } from "../../_components/task-header";
import {
  TASK_HEADER_MIDDLE_CLASS,
  TaskAside,
  getTaskAsideRootProps,
} from "../../_components/task-layout";
import { TaskFrame, type TaskFrameAside } from "../../shell/task-frame";

export type StoryLink = NonNullable<React.ComponentProps<typeof TaskClose>["link"]>;

/**
 * A story screen's frame: the ✕, the story's dots in the header's middle, the stage and the bar.
 * `hosted` is the same frame inside a task that keeps the window's height itself (the lesson
 * player), where the story takes the room the task's own header, bar and aside had.
 */
export function StoryFrame({
  aside,
  bar,
  children,
  dots,
  exitHref,
  headerEnd,
  headless = false,
  hosted = false,
  link,
}: {
  aside?: TaskFrameAside | null;
  bar: React.ReactNode;
  children: React.ReactNode;
  dots: React.ReactNode;
  exitHref: string;
  headerEnd?: React.ReactNode;
  /** Under a header the host keeps: only the stage and the bar. */
  headless?: boolean;
  hosted?: boolean;
  /** The host's own link for the ✕, where the task runs outside the app's frame. */
  link?: StoryLink;
}) {
  if (headless) {
    return (
      <div className="flex min-h-0 flex-1 flex-col" data-slot="story-frame">
        {children}
        {bar}
      </div>
    );
  }

  if (!hosted) {
    return (
      <TaskFrame
        aside={aside}
        bar={bar}
        exitHref={exitHref}
        fit="always"
        headerEnd={headerEnd}
        headerTitle={dots}
      >
        {children}
      </TaskFrame>
    );
  }

  const root = aside ? getTaskAsideRootProps({ width: aside.width }) : undefined;

  return (
    <div
      className={cn("flex min-h-0 flex-1 flex-col", root?.className)}
      data-aside={root?.["data-aside"]}
      data-slot="story-frame"
    >
      <TaskHeader className="bg-background sticky top-0">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose href={exitHref} link={link} />
          </TaskHeaderSide>
          <div className={TASK_HEADER_MIDDLE_CLASS}>{dots}</div>
          <TaskHeaderSide align="end">{headerEnd}</TaskHeaderSide>
        </TaskHeaderBar>
      </TaskHeader>
      {children}
      {bar}

      {aside && (
        <TaskAside footer={aside.footer} label={aside.label} meta={aside.meta} title={aside.title}>
          {aside.children}
        </TaskAside>
      )}
    </div>
  );
}
