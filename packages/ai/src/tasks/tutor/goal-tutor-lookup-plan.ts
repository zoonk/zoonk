import { type TutorLink } from "./goal-tutor-pages";

export const PLAN_LOOKUPS = ["challenges"] as const;

export type PlanLookUp = (typeof PLAN_LOOKUPS)[number];

export type PlanLookUpFound = {
  /** The phase challenges still ahead, in phase order. */
  challenges: {
    link: TutorLink | null;
    /** Still in the plan, but starting it needs Plus. */
    locked: boolean;
    /** The phase it belongs to; `name` is null for an exam's phases, which `kind` names. */
    phase: { index: number; kind: string; name: string | null } | null;
  }[];
  done: { challenges: number; mocks: number };
  what: "challenges";
};

export const PLAN_LOOKUP_USES: Record<PlanLookUp, string> = {
  challenges:
    "every phase challenge still ahead (in phase order): its phase, whether starting it needs Plus (`locked`) and its link, and how many challenges and mock exams they already did. Takes no `area` or `query`. For which challenges are still ahead.",
};
