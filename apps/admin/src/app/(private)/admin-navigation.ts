import { type InboxQueueName } from "@/data/inbox/get-inbox";
import {
  BarChart3Icon,
  BookOpenIcon,
  BrainCircuitIcon,
  Building2Icon,
  CpuIcon,
  CreditCardIcon,
  FilePenLineIcon,
  FileTextIcon,
  FileWarningIcon,
  FlagIcon,
  GraduationCapIcon,
  HandshakeIcon,
  HomeIcon,
  ImageIcon,
  LandmarkIcon,
  LayersIcon,
  ListChecksIcon,
  type LucideIcon,
  MailIcon,
  MessageSquareTextIcon,
  MessagesSquareIcon,
  MicIcon,
  MicOffIcon,
  NetworkIcon,
  ScaleIcon,
  SchoolIcon,
  TargetIcon,
  TerminalIcon,
  TrophyIcon,
  UserXIcon,
  UsersIcon,
} from "lucide-react";
import { type Route } from "next";

type AdminNavItem = { icon: LucideIcon; label: string; queue?: InboxQueueName; url: Route };

/**
 * The sidebar, grouped by the job staff come to do: work a queue, look after a customer, help a
 * learner, look at content, check the numbers. One name per thing: every page, link and palette entry uses these labels.
 */
export const adminNavigation: { items: AdminNavItem[]; label?: string }[] = [
  { items: [{ icon: HomeIcon, label: "Home", url: "/" }] },
  {
    items: [
      {
        icon: MessageSquareTextIcon,
        label: "Feedback",
        queue: "feedback",
        url: "/feedback/messages",
      },
      {
        icon: MicIcon,
        label: "Disputed recordings",
        queue: "disputedRecordings",
        url: "/feedback/recordings",
      },
      {
        icon: FilePenLineIcon,
        label: "Content fixes",
        queue: "contentFixes",
        url: "/content-fixes",
      },
      {
        icon: FileWarningIcon,
        label: "Source changes",
        queue: "sourceChanges",
        url: "/review-flags",
      },
      {
        icon: UserXIcon,
        label: "Account deletions",
        queue: "accountDeletions",
        url: "/account-deletions",
      },
      { icon: LandmarkIcon, label: "Law changes", queue: "lawChanges", url: "/law-changes" },
      { icon: ScaleIcon, label: "Page disputes", queue: "pageDisputes", url: "/page-disputes" },
      { icon: FlagIcon, label: "Reported pages", queue: "reports", url: "/reports" },
    ],
    label: "Inbox",
  },
  {
    items: [
      { icon: SchoolIcon, label: "Schools", queue: "schools", url: "/schools" },
      { icon: HandshakeIcon, label: "Teams", queue: "teams", url: "/teams" },
      { icon: Building2Icon, label: "Company pages", url: "/companies" },
    ],
    label: "Customers",
  },
  {
    items: [
      { icon: UsersIcon, label: "Users", url: "/users" },
      { icon: CreditCardIcon, label: "Subscriptions", url: "/subscriptions" },
      { icon: TargetIcon, label: "Goal requests", url: "/prompts" },
      { icon: MessagesSquareIcon, label: "Buddy questions", url: "/questions" },
      { icon: MailIcon, label: "Newsletter", url: "/newsletter" },
    ],
    label: "Learners",
  },
  {
    items: [
      { icon: BookOpenIcon, label: "Courses", url: "/courses" },
      { icon: LayersIcon, label: "Lessons", url: "/lessons" },
      { icon: ListChecksIcon, label: "Practice questions", url: "/items" },
      { icon: BrainCircuitIcon, label: "Skills", url: "/skills" },
      { icon: GraduationCapIcon, label: "Exams", url: "/exams" },
      { icon: FileTextIcon, label: "Sources", url: "/sources" },
      { icon: ImageIcon, label: "Media", url: "/media" },
      { icon: NetworkIcon, label: "Mind maps", url: "/mind-maps" },
    ],
    label: "Library",
  },
  {
    items: [
      { icon: BarChart3Icon, label: "Stats", url: "/stats" },
      { icon: TrophyIcon, label: "Leaderboard", url: "/leaderboard" },
      { icon: CpuIcon, label: "AI", url: "/ai" },
    ],
    label: "Numbers",
  },
];

/** Pages the sidebar doesn't list: each is one click from its place, and the palette finds them. */
export const CLI_LOGINS_PAGE: AdminNavItem = {
  icon: TerminalIcon,
  label: "CLI logins",
  url: "/cli-logins",
};

const MISSING_AUDIO_PAGE: AdminNavItem = {
  icon: MicOffIcon,
  label: "Missing audio",
  url: "/media/missing-audio",
};

export const adminPages: AdminNavItem[] = [
  ...adminNavigation.flatMap((group) => group.items),
  MISSING_AUDIO_PAGE,
  CLI_LOGINS_PAGE,
];

/** A record or a tile wears its page's icon, the one the sidebar and the palette show for it. */
export function pageIcon(href: string): LucideIcon {
  const path = href.split("?")[0];
  return adminPages.find((page) => page.url === path)?.icon ?? CpuIcon;
}
