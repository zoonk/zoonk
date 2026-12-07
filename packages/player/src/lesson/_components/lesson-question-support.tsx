import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { type ComponentProps, type ReactNode } from "react";
import { LessonContext } from "./lesson-step-text";
import { ScreenSupport } from "./screen-support";

export function LessonQuestionSupport({
  children,
  context,
  data,
  visual,
}: {
  children?: ReactNode;
  context?: string;
  data: string | null;
  visual: ComponentProps<typeof LessonVisual>["visual"];
}) {
  return (
    <ScreenSupport>
      {children}
      <LessonContext>{context}</LessonContext>
      <LessonVisual compact visual={visual} />
      <LessonContext>{data ?? undefined}</LessonContext>
    </ScreenSupport>
  );
}
