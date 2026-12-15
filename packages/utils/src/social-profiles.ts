/**
 * Where Zoonk posts, in the order every "Follow us" list shows them. The app's Help page and the
 * blog read this one list, so a profile added or dropped changes both.
 */
const PROFILES = [
  { en: "https://x.com/zoonkcom", label: "X", name: "x", pt: "https://x.com/zoonkbr" },
  {
    en: "https://www.linkedin.com/company/zoonk",
    label: "LinkedIn",
    name: "linkedin",
    pt: "https://www.linkedin.com/company/zoonk",
  },
  {
    en: "https://github.com/zoonk",
    label: "GitHub",
    name: "github",
    pt: "https://github.com/zoonk",
  },
  {
    en: "https://www.instagram.com/zoonkcom",
    label: "Instagram",
    name: "instagram",
    pt: "https://www.instagram.com/zoonkbr",
  },
  {
    en: "https://www.youtube.com/@zoonkcom",
    label: "YouTube",
    name: "youtube",
    pt: "https://www.youtube.com/@zoonkbr",
  },
  {
    en: "https://www.threads.net/@zoonkcom",
    label: "Threads",
    name: "threads",
    pt: "https://www.threads.net/@zoonkbr",
  },
  {
    en: "https://www.reddit.com/r/zoonk",
    label: "Reddit",
    name: "reddit",
    pt: "https://www.reddit.com/r/ZoonkBrasil",
  },
  {
    en: "https://www.tiktok.com/@zoonkcom",
    label: "TikTok",
    name: "tiktok",
    pt: "https://www.tiktok.com/@zoonkbr",
  },
  {
    en: "https://www.facebook.com/zoonkcom",
    label: "Facebook",
    name: "facebook",
    pt: "https://www.facebook.com/zoonkbr",
  },
] as const;

export function getSocialProfiles(locale: string) {
  return PROFILES.map(({ en, label, name, pt }) => ({
    label,
    name,
    url: locale === "pt" ? pt : en,
  }));
}
