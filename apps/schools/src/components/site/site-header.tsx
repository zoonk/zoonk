import { type SitePath } from "@/lib/alternates";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteMenu } from "@zoonk/ui/components/site-menu";
import { getExtracted } from "next-intl/server";
import { HomeLink } from "./home-link";

async function getPages() {
  const t = await getExtracted();

  return [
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
  ] as const satisfies readonly { href: SitePath; label: string }[];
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
  const [t, pages] = await Promise.all([getExtracted(), getPages()]);

  const drawLinks = (className: string) =>
    pages.map(({ href, label }) => (
      <Link
        aria-current={href === current ? "page" : undefined}
        className={className}
        href={href}
        key={href}
      >
        {label}
      </Link>
    ));

  return (
    <SiteMenu
      acts={<WayIn />}
      closeLabel={t("Close")}
      home={<HomeLink />}
      label={t("Menu")}
      rows={drawLinks("st-acc st-acc-link")}
      tone={tone}
      words={drawLinks("st-nav-word")}
    />
  );
}
