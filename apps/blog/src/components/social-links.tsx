import { type AuthorSocial } from "@/lib/authors";
import { SOCIAL_ICONS } from "@zoonk/ui/components/social-icons";
import { getSocialProfiles } from "@zoonk/utils/social-profiles";

const SOCIAL_LINKS = getSocialProfiles("en");

export function SocialLink({ link }: { link: AuthorSocial }) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={link.label}
      className="hit-area relative flex size-11 items-center justify-center rounded-lg text-(--st-muted) transition-colors outline-none hover:text-(--st-ink,#fff) focus-visible:ring-[3px] focus-visible:ring-(--st-ink,#fff) focus-visible:ring-inset"
    >
      <link.icon size={16} />
    </a>
  );
}

export function SocialLinks() {
  return (
    <nav className="-mx-3.5 grid w-fit grid-cols-5 gap-1 sm:grid-cols-9" aria-label="Social media">
      {SOCIAL_LINKS.map((link) => (
        <SocialLink key={link.label} link={{ ...link, icon: SOCIAL_ICONS[link.name] }} />
      ))}
    </nav>
  );
}
