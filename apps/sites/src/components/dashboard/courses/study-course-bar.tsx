"use client";

import { startTeamCourseAction } from "@/lib/dashboard/course-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";

/** Opens a team course as a learner, where only the company's own people can. */
export function StudyCourseBar({ courseId }: { courseId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [starting, startTransition] = useTransition();

  function study() {
    startTransition(async () => {
      const { data, error } = await safeAsync(() =>
        startTeamCourseAction({ courseId, timeZone: getLocalTimeZone() }),
      );

      unstable_rethrow(error);

      if (data?.isReady) {
        router.push("/today");
      } else {
        showErrorToast(t("That didn’t work. Try again."));
      }
    });
  }

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={starting} className="w-full lg:w-auto" onClick={study} size="lg">
          {t({ description: "Starts learning a course, or goes on with it.", message: "Study" })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
