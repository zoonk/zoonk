import { subscribeToNewsletterAction } from "@/lib/newsletter-action";
import { SITE_LINKS } from "@/lib/site-links";
import { EmailSignupForm } from "@zoonk/ui/components/email-signup-form";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { SITE_URL } from "@zoonk/utils/url";
import { SocialLinks } from "./social-links";

/** Read once when the server starts, so rendering never depends on the clock. */
const COPYRIGHT = `© ${new Date().getFullYear()} Zoonk`;

const FOOTER_LINKS = [
  ...SITE_LINKS,
  { href: `${SITE_URL}/courses`, label: "Courses" },
  { href: `${SITE_URL}/support`, label: "Help" },
  { href: `${SITE_URL}/privacy`, label: "Privacy" },
  { href: `${SITE_URL}/terms`, label: "Terms" },
] as const;

export function SiteFooter({ newsletter }: { newsletter: boolean }) {
  return (
    <div className="st-band">
      <footer className="st-wrap blog-foot">
        <span className="st-foot-logo">
          <ZoonkLogo />
        </span>

        {newsletter && (
          <div className="st-newsletter" id="newsletter">
            <EmailSignupForm
              action={subscribeToNewsletterAction}
              description="Emails about new features, product updates and offers."
              done="Thanks! Your email is in."
              failed="Couldn’t add your email. Try again."
              inputId="newsletter-email"
              label="News and offers"
              placeholder="Email"
              submit="Get updates"
            />
          </div>
        )}

        <SocialLinks />

        <div className="st-legal">
          <p>{COPYRIGHT}</p>
          <nav aria-label="Footer">
            {FOOTER_LINKS.map((link) => (
              <a href={link.href} key={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
