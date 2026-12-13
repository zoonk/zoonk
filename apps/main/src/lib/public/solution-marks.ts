import { type SolutionSlug } from "@/lib/public/marketing-pages";
import { type CourseCategory } from "@zoonk/utils/categories";
import {
  BackpackIcon,
  BriefcaseBusinessIcon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  StoreIcon,
  TelescopeIcon,
} from "lucide-react";

/** A solution takes the hue its subject has on a course page, so the two read alike. */
export const SOLUTION_MARKS: Readonly<
  Record<SolutionSlug, { icon: LucideIcon; subject: CourseCategory }>
> = {
  "career-change": { icon: BriefcaseBusinessIcon, subject: "tech" },
  "exam-prep": { icon: GraduationCapIcon, subject: "exams" },
  "grow-your-business": { icon: StoreIcon, subject: "business" },
  "language-learning": { icon: LanguagesIcon, subject: "languages" },
  "learn-anything": { icon: TelescopeIcon, subject: "science" },
  "school-and-college": { icon: BackpackIcon, subject: "math" },
};
