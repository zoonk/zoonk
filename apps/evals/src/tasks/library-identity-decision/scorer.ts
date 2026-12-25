import { createBooleanScorer } from "@/lib/evaluation-routes";
import {
  type LibraryIdentityItem,
  type LibraryIdentitySubject,
} from "@zoonk/ai/tasks/identity/library-identity-subject";

/** Candidates in `others` are unlabeled; `position` places the labeled candidate among them. */
export type LibraryIdentityDecisionInput = {
  subject: LibraryIdentitySubject;
  candidate: LibraryIdentityItem;
  others?: LibraryIdentityItem[];
  position?: number;
};

export type LibraryIdentityDecisionOutput = { reuse: boolean };
export type LibraryIdentityDecisionExpected = { reuse: boolean };

export const scoreLibraryIdentityDecision = createBooleanScorer({
  field: "reuse",
  labels: { no: "generate", yes: "reuse" },
});
