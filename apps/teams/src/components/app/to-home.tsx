import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Params = Promise<{ company: string }>;

async function Leave({ params }: { params: Params }) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: getCompanyPath(company), locale });
}

/** For a page whose job is on Home now, so a link somebody was sent still leads to it. */
export function ToHome({ params }: { params: Params }) {
  return (
    <Suspense>
      <Leave params={params} />
    </Suspense>
  );
}
