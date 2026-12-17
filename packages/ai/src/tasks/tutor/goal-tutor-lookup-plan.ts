import { type TutorLink } from "./goal-tutor-pages";

export const PLAN_LOOKUPS = ["challenges"] as const;

export type PlanLookUp = (typeof PLAN_LOOKUPS)[number];

export type PlanLookUpFound = {
  /** The fights still to win, in path order; on a language plan with Plus, the calls still ahead. */
  challenges: { link: TutorLink | null; stage: number }[];
  done: { challenges: number; mocks: number };
  what: "challenges";
};

export const PLAN_LOOKUP_USES: Record<PlanLookUp, string> = {
  challenges:
    "every Trickster's fight still to win and, on a language plan, every Conversation still ahead, in order: the number of its stage and its link, and how many they already finished along with their mock exams. Takes no `area` or `query`. For which ones are still ahead.",
};
