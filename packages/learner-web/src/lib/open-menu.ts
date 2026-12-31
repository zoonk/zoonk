import { BriefcaseIcon, GaugeIcon, LayoutGridIcon, PackageIcon, TagIcon } from "lucide-react";
import { MENU_URLS } from "./menu-urls";

/** What the frame lists for everyone, apart from `menu.ts` so a visitor loads no other page's icon. */
export const OPEN_MENU = {
  courses: { icon: LayoutGridIcon, url: MENU_URLS.courses },
  dashboard: { icon: GaugeIcon, url: MENU_URLS.dashboard },
  jobs: { icon: BriefcaseIcon, url: MENU_URLS.jobs },
  pricing: { icon: TagIcon, url: MENU_URLS.pricing },
  products: { icon: PackageIcon, url: MENU_URLS.products },
} as const;
