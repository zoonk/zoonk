import { getCompanyPath } from "@/lib/company-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/settings/signing-in">;

/** Links to join are made and stopped where people are brought in. */
async function ToLinks({ params }: Props) {
  const [{ company }, locale] = await Promise.all([params, getAppLocale()]);
  return permanentRedirect({ href: getCompanyPath(company, "/people/link"), locale });
}

export default function SigningInPage(props: Props) {
  return (
    <Suspense fallback={null}>
      <ToLinks {...props} />
    </Suspense>
  );
}
