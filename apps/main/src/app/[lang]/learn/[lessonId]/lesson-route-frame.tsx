"use client";

import { Link } from "@/i18n/navigation";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "@zoonk/learn/_components/task-header";
import {
  TaskAside,
  TaskAsideContent,
  TaskBody,
  getTaskAsideRootProps,
} from "@zoonk/learn/_components/task-layout";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { TaskStudyBlockSkipMenu } from "@zoonk/learn/session/study-block-skip-menu";
import { WaitTopBarBack } from "@zoonk/learn/wait/wait-screen";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

type LessonAbout = { description: string; estimatedMinutes?: number; title: string };

export function LessonRouteFrame({
  children,
  exitHref,
  footer,
  lead,
  lesson,
}: {
  children: React.ReactNode;
  exitHref: string;
  footer?: React.ReactNode;
  lead?: React.ReactNode;
  lesson: LessonAbout;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const asideRoot = getTaskAsideRootProps();

  const minutes =
    lesson.estimatedMinutes === undefined ? undefined : formatDuration(lesson.estimatedMinutes);

  return (
    <div
      className={cn("bg-background flex min-h-dvh flex-col", asideRoot.className)}
      data-aside={asideRoot["data-aside"]}
    >
      <TaskHeader className="bg-background sticky top-0">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <WaitTopBarBack>
              <TaskClose href={exitHref} link={Link} />
            </WaitTopBarBack>
          </TaskHeaderSide>

          <TaskHeaderTitle title={lesson.title} />

          <TaskHeaderSide align="end">
            <TaskStudyBlockSkipMenu />
          </TaskHeaderSide>
        </TaskHeaderBar>
      </TaskHeader>

      <main className="flex flex-1 flex-col">
        <TaskBody>
          {lead}

          <TaskAsideContent>
            <p className={cn("text-muted-foreground", lead && "with-aside:block hidden text-sm")}>
              {lesson.description}
            </p>
          </TaskAsideContent>

          {children}
        </TaskBody>
      </main>

      {footer}

      <TaskAside label={t("About this lesson")} meta={minutes} title={t("About this lesson")} />
    </div>
  );
}
