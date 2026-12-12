import { type SolutionSlug } from "@/lib/public/marketing-pages";
import { type SolutionContent } from "../solution-page";
import { getAnySubjectSolution } from "./any-subject";
import { getCareerChangeSolution } from "./career-change";
import { getExamPrepSolution } from "./exam-prep";
import { getGrowYourBusinessSolution } from "./grow-your-business";
import { getLanguageLearningSolution } from "./language-learning";
import { getSchoolAndCollegeSolution } from "./school-and-college";

export const SOLUTION_CONTENT: Readonly<Record<SolutionSlug, () => Promise<SolutionContent>>> = {
  "career-change": getCareerChangeSolution,
  "exam-prep": getExamPrepSolution,
  "grow-your-business": getGrowYourBusinessSolution,
  "language-learning": getLanguageLearningSolution,
  "learn-anything": getAnySubjectSolution,
  "school-and-college": getSchoolAndCollegeSolution,
};
