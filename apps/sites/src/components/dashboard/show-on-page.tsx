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
    message,
    onStart,
    shown,
  }: {
    id: string;
    message?: string;
    /** Draws the change before the server answers. */
    onStart?: () => void;
    shown: boolean;
  }) {
    const change = {
      id,
      model: "AcademyCourse" as const,
      ...(shown ? { show: true as const } : { hide: true as const }),
    };

    publish({
      message: message ?? (shown ? t("It’s on your page") : t("It’s off your page")),
      onStart,
      save: (keyOf) => publishChangeAction(change, keyOf(change)),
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
