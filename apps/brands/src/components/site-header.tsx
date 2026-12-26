import { Link } from "@/i18n/navigation";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteMenuBar } from "@zoonk/ui/components/site-menu-bar";
import { SiteName } from "@zoonk/ui/components/site-name";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { BRAND_LOGIN_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { HOW_ID } from "./section-ids";

function HomeLink() {
  const t = useExtracted();

  return (
    <Link className="st-home" href="/">
      <SiteName>
        {t({
          description:
            "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for brands”, our service for companies.",
          message: "for brands",
        })}
      </SiteName>
    </Link>
  );
}

export type SitePlace = "/docs" | "/pricing";

function usePages() {
  const t = useExtracted();

  return [
    {
      href: `/#${HOW_ID}`,
      label: t({
        description: "In the site's menu: leads to what a company's page does, step by step.",
        message: "How it works",
      }),
    },
    { href: "/pricing", label: t("Pricing") },
    {
      href: "/docs",
      label: t({
        description:
          "In the site's menu and footer: leads to the guide on running a company's page from its own AI.",
        message: "Docs",
      }),
    },
  ];
}

export function SiteHeader({ current, tone }: { current?: SitePlace; tone: Tone }) {
  const t = useExtracted();

  return (
    <SiteMenuBar
      closeLabel={t("Close")}
      current={current}
      home={<HomeLink />}
      label={t("Menu")}
      link={Link}
      login={
        <PendingLink className="st-login" href={BRAND_LOGIN_URL}>
          {t("Log in")}
        </PendingLink>
      }
      pages={usePages()}
      tone={tone}
    />
  );
}
