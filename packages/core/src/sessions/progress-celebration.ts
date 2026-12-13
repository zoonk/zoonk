import {
  type OwnedCertificateFacts,
  unshownCertificatesSchema,
} from "../certificates/certificate-contract";
import { type MilestoneView, milestoneSchema } from "./completion-contract";
import { type Reached } from "./reached";
import { reachedSchema } from "./reached-schema";

/** Off-session results share one ceremony and newly reached belt/Energy levels. */
export type ProgressCelebration = {
  ceremony: MilestoneView | null;
  certificates: OwnedCertificateFacts[];
  reached: Reached;
};

export const progressCelebrationShape = {
  ceremony: milestoneSchema
    .nullable()
    .meta({
      description:
        "The one milestone the learner hasn't been shown yet (a belt this work crossed, new glasses), until it's marked as shown; null when there's none",
    }),
  certificates: unshownCertificatesSchema,
  reached: reachedSchema.meta({
    description:
      "The belt level and the tenth of Energy this work took the learner to, to celebrate on its result; nothing on a repeat, which celebrates none of it again",
  }),
};
