import { SocialLinks } from "@zoonk/ui/patterns/person-page/social-links";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { GlobeIcon } from "lucide-react";

export const FACT_LINK_CLASS =
  "hover:text-foreground focus-visible:ring-ring/50 hit-area-nearest relative flex min-w-0 items-center gap-1.5 rounded-sm transition-colors outline-none focus-visible:ring-[3px]";

export const PROFILE_FACTS_CLASS = "flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5";

/** A page elsewhere, in the row under someone's name. `globe` marks their own website. */
export function ProfileLink({
  children,
  globe = false,
  href,
}: {
  children: React.ReactNode;
  globe?: boolean;
  href: string;
}) {
  return (
    <a className={FACT_LINK_CLASS} href={href} rel="noopener">
      {globe && <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />}
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </a>
  );
}

/** One we have no mark for would be a second globe, beside the company's website, that says nothing. */
export function CompanyLinks({ links, ...props }: React.ComponentProps<typeof SocialLinks>) {
  const marked = links.filter((link) => getSocialNetwork(link));
  return marked.length > 0 && <SocialLinks {...props} links={marked} />;
}
