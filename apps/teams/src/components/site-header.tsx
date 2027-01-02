import { type LawPath } from "@/lib/laws";
import { MENU_PATHS, type OpenPath } from "@/lib/site-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteMenu } from "@zoonk/ui/components/site-menu";
import { useExtracted } from "next-intl";
import { HomeLink } from "./home-link";
import { TalkToUs } from "./talk-to-us";

function PageLinks({ className, current }: { className: string; current?: LawPath | OpenPath }) {
  const t = useExtracted();

  const names: Record<(typeof MENU_PATHS)[number], string> = {
    "/courses": t("Courses"),
    "/docs": t({
      description:
        "In the site's menu: leads to the guides for connecting a company's own AI, such as Claude.",
      message: "Docs",
    }),
    "/practice": t({
      description:
        "In the site's menu: leads to the page about phone calls people practice with an AI before the real one.",
      message: "Practice calls",
    }),
    "/pricing": t("Pricing"),
    "/required": t({
      description:
        "In the site's menu and in search results: the training a law asks a company to give its people.",
      message: "Mandatory training",
    }),
    "/your-ai": t({
      description:
        "In the site's menu: leads to the page about asking for a course from the AI a company already uses, such as Claude or ChatGPT.",
      message: "Your own AI",
    }),
  };

  return MENU_PATHS.map((path) => (
    <Link
      aria-current={current === path ? "page" : undefined}
      className={className}
      href={path}
      key={path}
    >
      {names[path]}
    </Link>
  ));
}

export function SiteHeader({ current, tone }: { current?: LawPath | OpenPath; tone: Tone }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <SiteMenu
      acts={
        <>
          <span className="contents max-lg:hidden">
            <TalkToUs className="st-login" />
          </span>
          <a className="st-login" href={getLoginPath({ locale })}>
            {t("Log in")}
          </a>
        </>
      }
      closeLabel={t("Close")}
      home={<HomeLink />}
      label={t("Menu")}
      rows={
        <>
          <PageLinks className="st-acc st-acc-link" current={current} />
          <TalkToUs className="st-acc st-acc-link" />
        </>
      }
      tone={tone}
      words={<PageLinks className="st-nav-word" current={current} />}
    />
  );
}
