import { type FeatureSlug, type SolutionSlug } from "@/lib/public/marketing-pages";
import { KindIcon, type LearnKind } from "@zoonk/learn/_components/kind-tile";
import { cn } from "@zoonk/ui/lib/utils";
import {
  AwardIcon,
  BackpackIcon,
  BellIcon,
  BriefcaseBusinessIcon,
  CalendarDaysIcon,
  ChevronsRightIcon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  PaperclipIcon,
  StoreIcon,
  TelescopeIcon,
} from "lucide-react";

export const SOLUTION_ICONS: Readonly<Record<SolutionSlug, LucideIcon>> = {
  "career-change": BriefcaseBusinessIcon,
  "exam-prep": GraduationCapIcon,
  "grow-your-business": StoreIcon,
  "language-learning": LanguagesIcon,
  "learn-anything": TelescopeIcon,
  "school-and-college": BackpackIcon,
};

/** A feature the app draws as a kind of study wears that kind's mark; the rest a neutral icon. */
const FEATURE_MARKS: Readonly<Record<FeatureSlug, LearnKind | LucideIcon>> = {
  certificates: AwardIcon,
  challenges: "challenge",
  "conversation-practice": "conversation",
  "mind-maps": "mindMap",
  "mistake-review": "mistakes",
  "mock-exams": "mock",
  "personal-tutor": MessageCircleQuestionIcon,
  "short-lessons": "lesson",
  "skip-what-you-know": ChevronsRightIcon,
  "spaced-review": "review",
  "study-plan": CalendarDaysIcon,
  "study-reminders": BellIcon,
  "writing-feedback": "essay",
  "your-own-material": PaperclipIcon,
};

const MARK_CLASS = "size-4 shrink-0";

export function SolutionMark({ className, slug }: { className?: string; slug: SolutionSlug }) {
  const Icon = SOLUTION_ICONS[slug];
  return <Icon aria-hidden="true" className={cn(MARK_CLASS, "text-foreground", className)} />;
}

export function FeatureMark({ className, slug }: { className?: string; slug: FeatureSlug }) {
  const mark = FEATURE_MARKS[slug];

  if (typeof mark === "string") {
    return <KindIcon className={cn(MARK_CLASS, className)} kind={mark} />;
  }

  const Icon = mark;
  return <Icon aria-hidden="true" className={cn(MARK_CLASS, "text-foreground", className)} />;
}
