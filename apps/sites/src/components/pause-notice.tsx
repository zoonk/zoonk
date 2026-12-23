import { getUnreadPause } from "@/lib/company-pause";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";

/** Before a day opens, says once a month that the company's lessons are on the person's own plan. */
export async function PauseNotice() {
  if (await getUnreadPause()) {
    redirect({ href: "/paused", locale: await getAppLocale() });
  }

  return null;
}
