import { type FeatureSlug } from "@/lib/public/marketing-pages";
import { type LearnKind } from "@zoonk/learn/_components/kind-tile";
import {
  AwardIcon,
  BellIcon,
  ChevronsRightIcon,
  type LucideIcon,
  MapIcon,
  MessageCircleQuestionIcon,
  PaperclipIcon,
} from "lucide-react";

/**
 * A feature that is an activity takes that activity's mark; the rest take the color of what they
 * do: the plan and what it skips are progress (blue), a certificate is earned (violet).
 */
export type FeatureTone = "neutral" | "progress" | "reward";

export const FEATURE_MARKS: Readonly<
  Record<FeatureSlug, LearnKind | { icon: LucideIcon; tone: FeatureTone }>
> = {
  certificates: { icon: AwardIcon, tone: "reward" },
  challenges: "challenge",
  "conversation-practice": "conversation",
  "mind-maps": "mindMap",
  "mistake-review": "mistakes",
  "mock-exams": "mock",
  "personal-tutor": { icon: MessageCircleQuestionIcon, tone: "neutral" },
  "short-lessons": "lesson",
  "skip-what-you-know": { icon: ChevronsRightIcon, tone: "progress" },
  "spaced-review": "review",
  "study-plan": { icon: MapIcon, tone: "progress" },
  "study-reminders": { icon: BellIcon, tone: "neutral" },
  "writing-feedback": "essay",
  "your-own-material": { icon: PaperclipIcon, tone: "neutral" },
};
