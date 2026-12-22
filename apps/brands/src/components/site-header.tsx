import { Link } from "@/i18n/navigation";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { SiteSheet } from "@zoonk/ui/components/site-sheet";
import { SiteTop } from "@zoonk/ui/components/site-top";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { BRAND_LOGIN_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { HOW_ID } from "./section-ids";

function HomeLink() {
  const t = useExtracted();

  return (
    <Link className="brands-home" href="/">
      <span className="st-logo">
        <SiteLogo />
      </span>
      <span>
        <span className="sr-only">{`${BRAND_NAME} `}</span>
        {t({
          description:
            "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for brands”, our service for companies.",
          message: "for brands",
        })}
      </span>
    </Link>
  );
}

function PageLinks({ className, current }: { className: string; current?: "pricing" }) {
  const t = useExtracted();

  return (
    <>
      <Link className={className} href={`/#${HOW_ID}`}>
        {t({
          description: "In the site's menu: leads to what a company's page does, step by step.",
          message: "How it works",
        })}
      </Link>
      <Link
        aria-current={current === "pricing" ? "page" : undefined}
        className={className}
        href="/pricing"
      >
        {t("Pricing")}
      </Link>
    </>
  );
}

export function SiteHeader({ current, tone }: { current?: "pricing"; tone: Tone }) {
  const t = useExtracted();
  const menu = t("Menu");

  return (
    <SiteTop tone={tone}>
      <div className="st-wrap st-top-row">
        <HomeLink />
        <nav aria-label={menu} className="st-nav">
          <PageLinks className="st-nav-word" current={current} />
        </nav>
        <div className="st-acts">
          <a className="st-login" href={BRAND_LOGIN_URL}>
            {t("Log in")}
          </a>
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
