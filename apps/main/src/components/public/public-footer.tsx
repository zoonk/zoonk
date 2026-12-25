import {
  getMenuGroups,
  getMenuSolutions,
  getMenuTools,
} from "@/components/marketing/marketing-menu-data";
import { subscribeToNewsletterAction } from "@/lib/newsletter-actions";
import { LegalLink, Link } from "@zoonk/learner-web/i18n/navigation";
import { EmailSignupForm } from "@zoonk/ui/components/email-signup-form";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { BLOG_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { type ReactNode } from "react";
import { FooterLanguages } from "./footer-languages";
import { PageStartMark } from "./page-start";

/** Read once when the server starts, so rendering never depends on the clock. */
const COPYRIGHT_YEAR = String(new Date().getFullYear());

function FooterColumn({
  id,
  links,
  title,
}: {
  id: string;
  links: { href: string; name: string }[];
  title: string;
}) {
  return (
    <nav aria-labelledby={`footer-${id}`} className="st-foot-col">
      <p id={`footer-${id}`}>{title}</p>
      {links.map((link) => (
        <Link href={link.href} key={link.href}>
          {link.name}
        </Link>
      ))}
    </nav>
  );
}

async function SiteFooter({ pathname }: { pathname?: string }) {
  const [t, tools, groups, solutions, locale] = await Promise.all([
    getExtracted(),
    getMenuTools(),
    getMenuGroups(),
    getMenuSolutions(),
    lang(),
  ]);

  return (
    <footer className="st-wrap st-foot">
      {/* A phone's start bar would cover the footer's last row. */}
      <PageStartMark />
      <span className="st-foot-logo">
        <SiteLogo />
      </span>

      <FooterColumn
        id="solutions"
        links={solutions.map((item) => ({ href: item.href, name: item.name }))}
        title={t("Solutions")}
      />
      {[tools, ...groups].map((group) => (
        <FooterColumn
          id={group.id}
          key={group.id}
          links={group.rows.map((row) => ({ href: row.href, name: row.name }))}
          title={group.title}
        />
      ))}

      <div className="st-newsletter">
        <EmailSignupForm
          action={subscribeToNewsletterAction.bind(null, locale)}
          description={t({
            description:
              "Under 'News and offers' in the site's footer: what Zoonk's newsletter sends.",
            message: "Emails about new features, product updates and offers.",
          })}
          done={t({
            description: "Replaces the newsletter's email field once the address is saved.",
            message: "Thanks! Your email is in.",
          })}
          failed={t("Couldn’t add your email. Try again.")}
          label={t({
            description:
              "Above the email field in the site's footer: signing up for Zoonk's newsletter.",
            message: "News and offers",
          })}
          placeholder={t("Email")}
          submit={t({
            description: "The button that adds an email to Zoonk's free newsletter.",
            message: "Get updates",
          })}
        />
      </div>

      <div className="st-legal">
        <p>{t("© {year} Zoonk", { year: COPYRIGHT_YEAR })}</p>
        <nav aria-label={t("Footer")}>
          <Link href="/courses">{t("Courses")}</Link>
          <Link href="/brands">{t("Brands")}</Link>
          <Link href="/pricing">{t("Pricing")}</Link>
          <Link href="/download">{t("Get the app")}</Link>
          <a href={BLOG_URL}>{t("Blog")}</a>
          <Link href="/support">
            {t({ description: "[support] The help area for contacting Zoonk.", message: "Help" })}
          </Link>
          <LegalLink href="/privacy">
            {t({
              description: "[policy-link] A public footer link to Zoonk’s privacy policy.",
              message: "Privacy",
            })}
          </LegalLink>
          <LegalLink href="/terms">{t("Terms")}</LegalLink>
          <FooterLanguages pathname={pathname} />
        </nav>
      </div>
    </footer>
  );
}

/** What every public page ends on: the goal box's field where the page has one, then the footer. */
export function PublicBand({ closing, pathname }: { closing?: ReactNode; pathname?: string }) {
  return (
    <>
      {closing}
      <div className="st-band">
        <SiteFooter pathname={pathname} />
      </div>
    </>
  );
}
