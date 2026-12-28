import { BLOG_URL } from "@zoonk/utils/url";
import {
  AwardIcon,
  BellIcon,
  Brain,
  CalendarCheckIcon,
  ChartNoAxesColumnIcon,
  ChartSplineIcon,
  Gem,
  GlassesIcon,
  GraduationCapIcon,
  HistoryIcon,
  Home,
  IdCardLanyard,
  LifeBuoy,
  LogIn,
  MapIcon,
  MicIcon,
  NetworkIcon,
  Newspaper,
  NotebookPenIcon,
  PaletteIcon,
  PlusIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  SmileIcon,
  StoreIcon,
  SunIcon,
  TargetIcon,
  TimerIcon,
  UserRoundIcon,
  ZapIcon,
} from "lucide-react";
import { MENU_URLS } from "./menu-urls";
import { OPEN_MENU } from "./open-menu";

const menu = {
  ...OPEN_MENU,
  aboutYou: { icon: UserRoundIcon, url: MENU_URLS.aboutYou },
  activity: { icon: CalendarCheckIcon, url: MENU_URLS.activity },
  appearance: { icon: PaletteIcon, url: MENU_URLS.appearance },
  brands: { icon: StoreIcon, url: MENU_URLS.brands },
  buddy: { icon: SmileIcon, url: MENU_URLS.buddy },
  certificates: { icon: AwardIcon, url: MENU_URLS.certificates },
  collection: { icon: GlassesIcon, url: MENU_URLS.collection },
  download: { icon: SmartphoneIcon, url: MENU_URLS.download },
  energy: { icon: ZapIcon, url: MENU_URLS.energy },
  exam: { icon: GraduationCapIcon, url: MENU_URLS.exam },
  home: { icon: Home, url: MENU_URLS.home },
  journey: { icon: MapIcon, url: MENU_URLS.journey },
  lessons: { icon: HistoryIcon, url: MENU_URLS.lessons },
  level: { icon: Brain, url: MENU_URLS.level },
  login: { icon: LogIn, url: MENU_URLS.login },
  mindMaps: { icon: NetworkIcon, url: MENU_URLS.mindMaps },
  mistakes: { icon: NotebookPenIcon, url: MENU_URLS.mistakes },
  mistakesPractice: { icon: NotebookPenIcon, url: MENU_URLS.mistakesPractice },
  mock: { icon: TimerIcon, url: MENU_URLS.mock },
  patterns: { icon: ChartSplineIcon, url: MENU_URLS.patterns },
  privacy: { icon: ShieldCheckIcon, url: MENU_URLS.privacy },
  profile: { icon: IdCardLanyard, url: MENU_URLS.profile },
  reminders: { icon: BellIcon, url: MENU_URLS.reminders },
  score: { icon: TargetIcon, url: MENU_URLS.score },
  settings: { icon: SettingsIcon, url: MENU_URLS.settings },
  speaking: { icon: MicIcon, url: MENU_URLS.speaking },
  start: { icon: PlusIcon, url: MENU_URLS.start },
  stats: { icon: ChartNoAxesColumnIcon, url: MENU_URLS.stats },
  subscription: { icon: Gem, url: MENU_URLS.subscription },
  support: { icon: LifeBuoy, url: MENU_URLS.support },
  today: { icon: SunIcon, url: MENU_URLS.today },
} as const;

/** The blog is its own site, so a link to it is a plain link that Next neither prefetches nor routes. */
export const BLOG_LINK = { icon: Newspaper, url: BLOG_URL } as const;

export function getMenu<Key extends keyof typeof menu>(key: Key) {
  return menu[key];
}
