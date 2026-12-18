import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServedSpeed, type ServiceTier } from "../../provider-options";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import { challengeVisualSchema } from "../visuals/visual-schema";

/** A work case feels like a real job; a "What if" asks predictions about everyday life for overview courses. */
type ChallengeCaseVariant = "whatIf" | "work";

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the case and its people come before the decisions that use them. */
const messageSchema = z.object({ from: z.string(), text: z.string() });

export const challengePanelSchema = z.object({
  title: z.string().nullable(),
  metrics: z.array(z.object({ label: z.string(), value: z.string(), note: z.string().nullable() })),
  note: z.string().nullable(),
});

export const challengeNoteSchema = z.object({ text: z.string(), example: z.string().nullable() });

const choiceSchema = z.object({
  id: z.string(),
  text: z.string(),
  quality: z.enum(["strong", "fair", "weak"]),
  replies: z.array(messageSchema),
  timeJump: z.object({ label: z.string(), panel: challengePanelSchema.nullable() }).nullable(),
  note: challengeNoteSchema,
  next: z.string(),
});

export const challengeCaseSchema = z.object({
  title: z.string(),
  setting: z.string(),
  mission: z.string(),
  panels: z.array(challengePanelSchema),
  team: z.array(
    z.object({ id: z.string(), role: z.string(), expertise: z.string(), ai: z.boolean() }),
  ),
  startNodeId: z.string(),
  nodes: z.array(
    z.object({
      id: z.string(),
      messages: z.array(messageSchema),
      visual: challengeVisualSchema.nullable(),
      prompt: z.string(),
      choices: z.array(choiceSchema),
    }),
  ),
  endings: z.array(z.object({ id: z.string(), outcome: z.string() })),
  summary: z.array(z.string()),
});
/* oxlint-enable eslint/sort-keys */

export type WrittenChallengeCase = z.infer<typeof challengeCaseSchema>;

type ChallengeSkillInput = { name: string; description?: string | null };

export type ChallengeCaseParams = {
  practitioner?: boolean;
  language: string;
  country: string | null;
  level: CourseLevel;
  variant: ChallengeCaseVariant;
  courseTitle: string;
  chapterTitle: string;
  chapterDescription?: string | null;
  skills: ChallengeSkillInput[];
  /** Null for the general case. */
  field?: string | null;
  /** What code found wrong with an earlier attempt. */
  problems?: string[];
  data?: readonly ConfirmedDataTable[];
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  speed?: ServedSpeed;
  analytics?: AiGenerationContext;
};
