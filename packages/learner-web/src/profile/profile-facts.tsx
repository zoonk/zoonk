import { SOCIAL_ICONS } from "@zoonk/ui/components/social-icons";
import { cn } from "@zoonk/ui/lib/utils";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { GlobeIcon } from "lucide-react";

const FACT_LINK_CLASS =
  "hover:text-foreground focus-visible:ring-ring/50 hit-area relative flex min-w-0 items-center gap-1.5 rounded-sm transition-colors outline-none focus-visible:ring-[3px]";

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
      <span className="truncate">{children}</span>
    </a>
  );
}

/** Each network by its own mark, in the order they were given. A page we can't name isn't shown. */
export function SocialLinks({
  className,
  links,
}: {
  className?: string;
  links: readonly string[];
}) {
  const pages = links.flatMap((url) => {
    const network = getSocialNetwork(url);
    return network ? [{ ...network, url }] : [];
  });

  return (
    pages.length > 0 && (
      <ul className={cn("text-muted-foreground flex flex-wrap items-center gap-4", className)}>
        {pages.map(({ label, name, url }) => {
          const Icon = SOCIAL_ICONS[name];

          return (
            <li className="flex" key={name}>
              <a aria-label={label} className={FACT_LINK_CLASS} href={url} rel="noopener">
                <Icon aria-hidden="true" className="size-4" />
              </a>
            </li>
          );
        })}
      </ul>
    )
  );
}
