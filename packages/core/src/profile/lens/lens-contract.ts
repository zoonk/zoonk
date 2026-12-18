import {
  LENS_FORMS,
  type LensForm,
  MAX_LENS_WORLD_LENGTH,
} from "@zoonk/ai/tasks/profile/lens-catalog";
import { LessonOrder, type PreferenceSetBy } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** Bump when a facet or value is added or removed, so every lens compiles again against it. */
export const LENS_CATALOG_VERSION = 1;

export const lessonOrderSchema = z
  .enum(LessonOrder)
  .meta({
    description:
      "tryFirst puts each decision before the explanation linked to it; explainFirst puts the explanation first",
    id: "LessonOrder",
  });

const fromSaying = { sayingId: uuidSchema() };

export const lensEntrySchema = z.discriminatedUnion("facet", [
  z.object({
    ...fromSaying,
    facet: z.literal("world"),
    value: z.string().trim().min(1).max(MAX_LENS_WORLD_LENGTH),
  }),
  z.object({
    ...fromSaying,
    facet: z.literal("form"),
    stance: z.enum(["lead", "exclude"]),
    value: z.enum(LENS_FORMS),
  }),
  z.object({ ...fromSaying, facet: z.literal("order"), value: lessonOrderSchema }),
]);

export type LensEntry = z.infer<typeof lensEntrySchema>;

export const lensEntriesSchema = z.array(lensEntrySchema);

/** Where an entry came from: one of the learner's sayings, their own pick, how they study, or no one. */
export type LensBasis =
  | { kind: "saying"; sayingId: string; text: string }
  | { kind: "pick" }
  | { kind: "evidence" }
  | { kind: "default" };

export type LessonOrderView = {
  value: LessonOrder;
  /** Null while it's the default nobody set. */
  setBy: PreferenceSetBy | null;
  basis: LensBasis;
};

/** What one goal's lessons change for its learner, each entry pointing back to why. */
export type GoalLensView = {
  /** The catalog the entries were compiled against; null before the first compile. */
  catalogVersion: number | null;
  forms: { basis: LensBasis; stance: "lead" | "exclude"; value: LensForm }[];
  order: LessonOrderView;
  world: { basis: LensBasis; value: string }[];
};

export const DEFAULT_LESSON_ORDER: LessonOrder = "tryFirst";

/** What a lesson player needs to build a lesson's screens in the learner's order. */
export type PlayerLessonOrder = {
  /** Null for a guest or a learner without a goal, who play the default order. */
  goalId: string | null;
  /** True while the app changed the order and the learner hasn't finished a lesson that said so. */
  noticeOwed: boolean;
  setBy: PreferenceSetBy | null;
  value: LessonOrder;
};

/** One finished lesson the order could move: which order the learner switched it to early, if any. */
export const orderEvidenceSchema = z.array(
  z.object({ override: z.enum(LessonOrder).nullable(), runId: uuidSchema() }),
);

export type OrderEvidence = z.infer<typeof orderEvidenceSchema>;
