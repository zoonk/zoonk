import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteTop } from "@zoonk/ui/components/site-top";
import { getExtracted } from "next-intl/server";
import { HomeLink } from "./home-link";

export async function SiteHeader({ tone }: { tone: Tone }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <SiteTop tone={tone}>
      <div className="st-wrap st-top-row">
        <HomeLink />
        <div className="st-acts">
          <a className="st-login" href={getLoginPath({ locale })}>
            {t("Log in")}
          </a>
        </div>
      </div>
    </SiteTop>
  );
}
