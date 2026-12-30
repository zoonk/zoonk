import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** `problemId`: what people asked that the lesson answers. */
export const toNewLesson = (problemId: string) =>
  `/dashboard/lessons/new?${new URLSearchParams({ problem: problemId })}`;

export function MakeLessonLink({ problemId }: { problemId: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={cn(buttonVariants({ size: "lg" }), "shrink-0")}
      href={toNewLesson(problemId)}
    >
      {t("Make a lesson")}
    </LearnLink>
  );
}

export function MakeLessonBar({ problemId }: { problemId: string }) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterLink href={toNewLesson(problemId)}>{t("Make a lesson")}</EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}
