"use client";

import { startTeamCourseAction } from "@/lib/dashboard/course-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** zoonk.com says once what the company sees of its learners, then sends them back here. */
const CONSENT_THEN_TODAY = "/api/site-login?next=%2Ftoday";

/** Opens a team course as a learner, where only the company's own people can. */
export function StudyCourseBar({ courseId }: { courseId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [starting, startTransition] = useTransition();

  function study() {
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        startTeamCourseAction({ courseId, timeZone: getLocalTimeZone() }),
      );

      if (!data || !("needsConsent" in data)) {
        showErrorToast(t("That didn’t work. Try again."));
      } else if (data.needsConsent) {
        globalThis.location.assign(CONSENT_THEN_TODAY);
      } else {
        router.push("/today");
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
