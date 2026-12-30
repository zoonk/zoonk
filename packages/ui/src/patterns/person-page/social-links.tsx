import { SOCIAL_ICONS } from "@zoonk/ui/components/social-icons";
import { cn } from "@zoonk/ui/lib/utils";
import { readSocialLink } from "@zoonk/utils/social-links";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { GlobeIcon } from "lucide-react";

const NETWORK_NAMES = {
  bluesky: "Bluesky",
  discord: "Discord",
  facebook: "Facebook",
  github: "GitHub",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  mastodon: "Mastodon",
  medium: "Medium",
  pinterest: "Pinterest",
  reddit: "Reddit",
  telegram: "Telegram",
  threads: "Threads",
  tiktok: "TikTok",
  twitch: "Twitch",
  whatsapp: "WhatsApp",
  x: "X",
  youtube: "YouTube",
};

/** The network an address is on, or its site for any other. */
export function getLinkName(address: string): string {
  const network = readSocialLink(address)?.network;

  return network
    ? NETWORK_NAMES[network]
    : (getSocialNetwork(address)?.label ?? new URL(address).hostname.replace(/^www\./u, ""));
}

/** Its network's own mark, or a globe. */
export function LinkIcon({ address, className }: { address: string; className?: string }) {
  const network = getSocialNetwork(address);
  const Icon = network ? SOCIAL_ICONS[network.name] : GlobeIcon;
  return <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} />;
}

/**
 * A person's or a company's own addresses, each its network's mark or a globe: one block, so it moves
 * to the next line whole.
 */
export function SocialLinks({
  className,
  links,
  ...props
}: Omit<React.ComponentProps<"ul">, "children"> & {
  /** Web addresses, in the order shown. */
  links: readonly string[];
}) {
  return (
    <ul
      className={cn(
        "text-muted-foreground flex flex-wrap items-center gap-x-(--hit-gap-x) gap-y-(--hit-gap-y) [--hit-gap-x:--spacing(5)] [--hit-gap-y:--spacing(2)]",
        className,
      )}
      {...props}
    >
      {links.map((link) => (
        <li className="flex" key={link}>
          <a
            aria-label={getLinkName(link)}
            className="hit-area-nearest hover:text-foreground focus-visible:ring-ring/50 relative rounded-sm transition-colors outline-none focus-visible:ring-[3px]"
            href={link}
            rel="me noopener noreferrer"
            target="_blank"
          >
            <LinkIcon address={link} />
          </a>
        </li>
      ))}
    </ul>
  );
}
