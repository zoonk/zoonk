import { SOCIAL_ICONS } from "@zoonk/ui/components/brand-icons";
import { cn } from "@zoonk/ui/lib/utils";
import { readSocialLink } from "@zoonk/utils/social-links";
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

const ICONS: Partial<Record<keyof typeof NETWORK_NAMES, (typeof SOCIAL_ICONS)["x"]>> = SOCIAL_ICONS;

function describe(address: string) {
  const network = readSocialLink(address)?.network;
  const { hostname } = new URL(address);

  return {
    Icon: (network && ICONS[network]) || GlobeIcon,
    label: network ? NETWORK_NAMES[network] : hostname.replace(/^www\./u, ""),
  };
}

/** Someone's own addresses, each its network's mark or a globe: one block, so it moves to the next line whole. */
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
      className={cn("flex flex-wrap items-center gap-x-5 gap-y-2 sm:gap-x-4", className)}
      {...props}
    >
      {links.map((link) => {
        const { Icon, label } = describe(link);

        return (
          <li className="flex" key={link}>
            <a
              aria-label={label}
              className="hit-area hover:text-foreground focus-visible:ring-ring/50 relative rounded-sm outline-none focus-visible:ring-[3px]"
              href={link}
              rel="me noopener noreferrer"
              target="_blank"
            >
              <Icon aria-hidden="true" className="size-4" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
