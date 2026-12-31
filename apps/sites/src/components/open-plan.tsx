import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { InlineScript } from "@zoonk/ui/components/inline-script";
import { FirstShape } from "./first-shape";

/**
 * Opens someone's plan in the home's place, under the shape already on screen. Once the HTML is
 * streaming, a `redirect()` waits for the page's scripts and shows the company's empty page until
 * then. Leaving before the HTML has all arrived makes React report the parts still to come as failed.
 */
export async function OpenPlan() {
  const plan = getPathname({ href: "/learn", locale: await getAppLocale() });

  return (
    <>
      <InlineScript
        script={`addEventListener("DOMContentLoaded",()=>location.replace(${JSON.stringify(plan)}))`}
      />
      <FirstShape />
    </>
  );
}
