import { type FeatureSlug } from "@/lib/public/marketing-pages";
import { getKindIcon } from "@zoonk/learn/_components/kind-tile";
import {
  AwardIcon,
  BellIcon,
  BookOpenIcon,
  ChevronsRightIcon,
  HandIcon,
  type LucideIcon,
  MapIcon,
  PaperclipIcon,
} from "lucide-react";

/**
 * A feature that is a kind in the app takes that kind's icon; the tutor and the challenges take
 * the faces a learner meets there, the buddy's and the Trickster's. Each is drawn in its page's hue.
 */
export const FEATURE_MARKS: Readonly<Record<FeatureSlug, LucideIcon | "buddy" | "trickster">> = {
  certificates: AwardIcon,
  challenges: "trickster",
  "conversation-practice": getKindIcon("conversation"),
  "hands-on-practice": HandIcon,
  "mind-maps": getKindIcon("mindMap"),
  "mistake-review": getKindIcon("mistakes"),
  "mock-exams": getKindIcon("mock"),
  "personal-tutor": "buddy",
  "short-lessons": BookOpenIcon,
  "skip-what-you-know": ChevronsRightIcon,
  "spaced-review": getKindIcon("review"),
  "study-plan": MapIcon,
  "study-reminders": BellIcon,
  "writing-feedback": getKindIcon("essay"),
  "your-own-material": PaperclipIcon,
};
