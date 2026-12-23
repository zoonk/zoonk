import { type SitePath } from "@/lib/alternates";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteSheet } from "@zoonk/ui/components/site-sheet";
import { SiteTop } from "@zoonk/ui/components/site-top";
import { getExtracted } from "next-intl/server";
import { HomeLink } from "./home-link";

async function PageLinks({ className, current }: { className: string; current?: SitePath }) {
  const t = await getExtracted();

  const pages = [
    { href: "/features", label: t("Features") },
    { href: "/pricing", label: t("Pricing") },
    {
      href: "/towns",
      label: t({
        description:
          "In the site's menu: leads to the page for a town, a district or a network that runs several schools.",
        message: "For towns",
      }),
    },
    {
      href: "/safety",
      label: t({
        description: "In the site's menu: leads to how students and their data are protected.",
        message: "Safety",
      }),
    },
  ] as const;

  return pages.map(({ href, label }) => (
    <Link
      aria-current={current === href ? "page" : undefined}
      className={className}
      href={href}
      key={href}
    >
      {label}
    </Link>
  ));
}

/** Someone signed in goes back to their school; the page itself is the same for everyone. */
async function WayIn() {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <>
      <span className="signed-in:hidden contents">
        <a className="st-login" href={getLoginPath({ locale })}>
          {t("Log in")}
        </a>
      </span>
      <span className="signed-in:contents hidden">
        <Link className="st-login" href="/today">
          {t("Today")}
        </Link>
      </span>
    </>
  );
}

export async function SiteHeader({ current, tone }: { current?: SitePath; tone: Tone }) {
  const t = await getExtracted();
  const menu = t("Menu");

  return (
    <SiteTop tone={tone}>
      <div className="st-wrap st-top-row">
        <HomeLink />
        <nav aria-label={menu} className="st-nav">
          <PageLinks className="st-nav-word" current={current} />
        </nav>
        <div className="st-acts">
          <WayIn />
          <SiteSheet closeLabel={t("Close")} label={menu} logo={<HomeLink />}>
            <nav aria-label={menu} className="st-sheet-nav st-wrap">
              <PageLinks className="st-acc st-acc-link" current={current} />
            </nav>
          </SiteSheet>
        </div>
      </div>
    </SiteTop>
  );
}
