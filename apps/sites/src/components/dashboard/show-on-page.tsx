"use client";

import { publishChangeAction } from "@/lib/dashboard/change-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { usePublish } from "./use-publish";

/** Hides a course, or puts one on the company's page, by the course in the page's main language. */
export function useShowOnPage() {
  const t = useExtracted();
  const { publish, publishing } = usePublish();

  function setShown({
    id,
    onStart,
    shown,
  }: {
    id: string;
    /** Draws the change before the server answers. */
    onStart?: () => void;
    shown: boolean;
  }) {
    publish({
      message: shown ? t("It’s on your page") : t("It’s off your page"),
      onStart,
      save: () =>
        publishChangeAction({
          id,
          model: "AcademyCourse",
          ...(shown ? { show: true } : { hide: true }),
        }),
    });
  }

  return { setShown, showing: publishing };
}

/** At the end of a course's row, where customers don't find it. */
export function ShowCourseButton({
  busy,
  onClick,
  title,
}: {
  busy?: boolean;
  onClick: () => void;
  title: string;
}) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t("Show “{title}”", { title })}
      busy={busy}
      onClick={onClick}
      size="sm"
      variant="outline"
    >
      {t({ description: "Puts a hidden course back on a company's page.", message: "Show" })}
    </Button>
  );
}

/** The one next step of a course customers can't see yet. */
export function ShowOnPageBar({ courseId }: { courseId: string }) {
  const t = useExtracted();
  const { setShown, showing } = useShowOnPage();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={showing} onClick={() => setShown({ id: courseId, shown: true })}>
          {t("Show on your page")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
