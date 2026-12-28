const NETWORKS = {
  facebook: { hosts: ["facebook.com", "fb.com"], label: "Facebook" },
  github: { hosts: ["github.com"], label: "GitHub" },
  instagram: { hosts: ["instagram.com"], label: "Instagram" },
  linkedin: { hosts: ["linkedin.com"], label: "LinkedIn" },
  reddit: { hosts: ["reddit.com"], label: "Reddit" },
  threads: { hosts: ["threads.net", "threads.com"], label: "Threads" },
  tiktok: { hosts: ["tiktok.com"], label: "TikTok" },
  x: { hosts: ["x.com", "twitter.com"], label: "X" },
  youtube: { hosts: ["youtube.com", "youtu.be"], label: "YouTube" },
} as const;

export type SocialNetwork = keyof typeof NETWORKS;

const BY_HOST = new Map<string, SocialNetwork>(
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Its keys are the object's own.
  (Object.keys(NETWORKS) as SocialNetwork[]).flatMap((name) =>
    NETWORKS[name].hosts.map((host) => [host, name] as const),
  ),
);

/** `linkedin.com`, without what comes before it. */
const HOST_PARTS = 2;

/** The network a page is on, at its own address or one of its languages' (`de.linkedin.com`). */
export function getSocialNetwork(url: string): { label: string; name: SocialNetwork } | null {
  if (!URL.canParse(url)) {
    return null;
  }

  const { hostname } = new URL(url);
  const name = BY_HOST.get(hostname.split(".").slice(-HOST_PARTS).join("."));
  return name ? { label: NETWORKS[name].label, name } : null;
}
