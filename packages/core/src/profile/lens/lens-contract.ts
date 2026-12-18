import {
  LENS_FORMS,
  type LensForm,
  MAX_LENS_WORLD_LENGTH,
} from "@zoonk/ai/tasks/profile/lens-catalog";
import { LessonOrder, type PreferenceSetBy } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** Bump when a facet or value is added or removed, and owe a compile to every lens stored with an older one. */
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

export type LensBasis =
  | { kind: "saying"; sayingId: string; text: string }
  | { kind: "pick" }
  | { kind: "evidence" }
  | { kind: "default" };

export type LessonOrderView = {
  value: LessonOrder;
  setBy: PreferenceSetBy | null;
  basis: LensBasis;
};

export type GoalLensView = {
  catalogVersion: number | null;
  forms: { basis: LensBasis; stance: "lead" | "exclude"; value: LensForm }[];
  order: LessonOrderView;
  world: { basis: LensBasis; value: string }[];
};

export const DEFAULT_LESSON_ORDER: LessonOrder = "tryFirst";

export type PlayerLessonOrder = {
  goalId: string | null;
  noticeOwed: boolean;
  setBy: PreferenceSetBy | null;
  value: LessonOrder;
};

export const orderEvidenceSchema = z.array(
  z.object({ override: z.enum(LessonOrder).nullable(), runId: uuidSchema() }),
);

export type OrderEvidence = z.infer<typeof orderEvidenceSchema>;
