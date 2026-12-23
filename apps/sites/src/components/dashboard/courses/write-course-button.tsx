"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useWriteCourse } from "./use-write-course";

export function WriteCourseButton({ problemId }: { problemId: string }) {
  const t = useExtracted();
  const { starting, write } = useWriteCourse();

  return (
    <Button busy={starting} className="shrink-0" onClick={() => write({ problemId })} size="lg">
      {t("Write a course")}
    </Button>
  );
}

/** The same, as a problem's one main action. */
export function WriteCourseBar({ problemId }: { problemId: string }) {
  const t = useExtracted();
  const { starting, write } = useWriteCourse();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={starting} onClick={() => write({ problemId })}>
          {t("Write a course")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
