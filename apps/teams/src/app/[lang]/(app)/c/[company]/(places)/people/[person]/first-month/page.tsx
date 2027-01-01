import { getPersonPath } from "@/lib/lead-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/[person]/first-month">;

async function ToPerson({ params }: Pick<Props, "params">) {
  const [{ company, person }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: getPersonPath(company, person), locale });
}

/** Somebody's first month is the top of their own page. */
export default function FirstMonthPage({ params }: Props) {
  return (
    <Suspense>
      <ToPerson params={params} />
    </Suspense>
  );
}
