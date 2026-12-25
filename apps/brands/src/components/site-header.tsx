import { Link } from "@/i18n/navigation";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteHome, SiteMenu } from "@zoonk/ui/components/site-menu";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { BRAND_LOGIN_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { HOW_ID } from "./section-ids";

function HomeLink() {
  const t = useExtracted();

  return (
    <SiteHome link={Link}>
      {t({
        description:
          "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for brands”, our service for companies.",
        message: "for brands",
      })}
    </SiteHome>
  );
}

/** The page the header marks, in both its row and the phone's menu. */
export type SitePlace = "docs" | "pricing";

function PageLinks({ className, current }: { className: string; current?: SitePlace }) {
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
      <Link
        aria-current={current === "docs" ? "page" : undefined}
        className={className}
        href="/docs"
      >
        {t({
          description:
            "In the site's menu and footer: leads to the guide on running a company's page from its own AI.",
          message: "Docs",
        })}
      </Link>
    </>
  );
}

export function SiteHeader({ current, tone }: { current?: SitePlace; tone: Tone }) {
  const t = useExtracted();

  return (
    <SiteMenu
      acts={
        <PendingLink className="st-login" href={BRAND_LOGIN_URL}>
          {t("Log in")}
        </PendingLink>
      }
      closeLabel={t("Close")}
      home={<HomeLink />}
      label={t("Menu")}
      rows={<PageLinks className="st-acc st-acc-link" current={current} />}
      tone={tone}
      words={<PageLinks className="st-nav-word" current={current} />}
    />
  );
}
