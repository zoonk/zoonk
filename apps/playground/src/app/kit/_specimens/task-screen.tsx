"use client";

import { TaskHeaderMenu, type TaskSegment } from "@zoonk/learn/_components/task-header";
import { TaskBody } from "@zoonk/learn/_components/task-layout";
import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { TaskFrame, type TaskFrameAside } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";

const TITLE = "Why doesn't the electron fall in?";

/**
 * A task as a screen composes it for the verdict bar: the frame fits the window and its body is the
 * scroller, so a bar that grows makes the screen above shorter instead of covering it.
 */
export function TaskScreen({
  aside,
  bar,
  children,
  escHeld,
  segments,
}: {
  aside?: TaskFrameAside;
  bar: React.ReactNode;
  children: React.ReactNode;
  escHeld?: boolean;
  segments: readonly TaskSegment[];
}) {
  const answered = segments.filter((segment) => segment !== "ahead" && segment !== "returns");

  return (
    <LearnProvider adapters={ADAPTERS}>
      <TaskFrame
        aside={aside}
        bar={bar}
        escHeld={escHeld}
        exitHref="/kit"
        fit="always"
        headerEnd={
          <TaskHeaderMenu>
            <DropdownMenuItem>Report a problem</DropdownMenuItem>
          </TaskHeaderMenu>
        }
        headerTitle={TITLE}
        progress={{
          label: "Lesson progress",
          segments,
          value: Math.round((answered.length / segments.length) * 100),
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <TaskBody>{children}</TaskBody>
        </div>
      </TaskFrame>
    </LearnProvider>
  );
}

/** The buddy's ask as the bar draws it: its face alone on a phone. */
export function AskBuddy() {
  return (
    <Button
      aria-label="Ask Zu"
      className="question-ask with-aside:hidden h-11 shrink-0 max-lg:w-11 max-lg:px-0"
      data-slot="question-ask"
      size="lg"
      variant="outline"
    >
      <span aria-hidden="true" className="flex size-6 items-center justify-center *:size-6!">
        <BuddyArt buddy={BUDDY} view="face" />
      </span>
      <span className="max-lg:hidden">Ask</span>
    </Button>
  );
}
