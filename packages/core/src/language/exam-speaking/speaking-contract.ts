import { SPEAKING_EXAMS } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const speakingExamSchema = z
  .enum(SPEAKING_EXAMS)
  .meta({
    description: "DELE, DELF or DALF, the Goethe-Zertifikat, or Cambridge English",
    id: "SpeakingExam",
  });

const minutesSchema = z.object({ max: z.number(), min: z.number() });

const speakingTaskViewSchema = z
  .object({
    activity: z
      .string()
      .meta({
        description:
          "What the task asks the candidate to do, as a key shared across exams, such as `planTogether` (Goethe's \"Gemeinsam etwas planen\") or `monologue` (Cambridge's long turn). New keys can appear",
      }),
    key: z.string().meta({ description: "The task's key in its paper: `t1`, `p2`" }),
    minutes: minutesSchema.meta({ description: "The task's official speaking time" }),
    mode: z.enum(["monologue", "interaction", "monologueThenInteraction", "rolePlay"]),
    name: z.string().meta({ description: "The official name, in the exam's language" }),
    options: z.int().meta({ description: "How many cards the exam offers to choose from" }),
    prepMinutes: z
      .number()
      .meta({ description: "The preparation the exam gives it, or its share; 0 for none" }),
    prepShared: z
      .object({
        minutes: z.number(),
        tasks: z.array(z.int()).meta({ description: "The numbers of the tasks it covers, from 1" }),
      })
      .nullable()
      .meta({
        description:
          "The exam's preparation when several tasks share it (DELE B2: 20 minutes for Tasks 1 and 2); `prepMinutes` is then this task's share. Null when it's the task's own",
      }),
    role: z
      .enum(["examiner", "partner"])
      .meta({ description: "Whom the AI plays: the examiner, or the other candidate" }),
    stimulus: z.enum(["topic", "photos", "text", "data"]),
  })
  .meta({ id: "SpeakingTask" });

export type SpeakingTaskView = z.infer<typeof speakingTaskViewSchema>;

const speakingPaperTaskSchema = speakingTaskViewSchema
  .extend({
    criteria: z
      .array(z.object({ key: z.string(), name: z.string() }))
      .meta({ description: "The official criteria the task is rated on, in the exam's language" }),
    lastTry: z
      .object({
        atLevel: z.int().meta({ description: "How many of its estimates reach the exam's level" }),
        conversationId: uuidSchema().meta({ description: "The call, to see its result again" }),
        nearLevel: z
          .int()
          .meta({ description: "How many only reach it at the top of their range" }),
        rated: z.int().meta({ description: "How many criteria it has an estimate on; 0 for none" }),
      })
      .nullable()
      .meta({ description: "The learner's last finished try of this task on this goal" }),
  })
  .meta({ id: "SpeakingPaperTask" });

export type SpeakingPaperTaskView = z.infer<typeof speakingPaperTaskSchema>;

const speakingPassRuleSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("group"), min: z.number(), of: z.number() }),
    z.object({ kind: z.literal("paper"), min: z.number() }),
    z.object({ kind: z.literal("floor"), min: z.number() }),
    z.object({ kind: z.literal("none") }),
  ])
  .meta({
    description:
      "The paper's own rule: a minimum shared with another paper (`group`, DELE's with listening), its own minimum (`paper`), a floor below which the whole exam fails (`floor`, DELF), or none",
    id: "SpeakingPassRule",
  });

const paperFields = {
  exam: speakingExamSchema,
  language: z.string().meta({ description: "The exam's language: es, fr, de or en" }),
  level: z.enum(CEFR_LEVELS),
  paper: z.string().meta({ description: "The speaking paper's official name" }),
  source: z.string().meta({ description: "The exam owner's page the format comes from" }),
  title: z.string().meta({ description: "The exam and level: DELE B2, B2 First" }),
};

export const speakingPaperViewSchema = z
  .object({
    ...paperFields,
    access: z
      .enum(["open", "plusRequired", "callsPaused"])
      .meta({
        description:
          "Speaking tasks require Plus; calls are paused while the server can't make them",
      }),
    minutes: minutesSchema.meta({ description: "The paper's official speaking time" }),
    prepMinutes: z.number(),
    prepTasks: z
      .array(z.string())
      .meta({ description: "The tasks the paper's preparation covers" }),
    tasks: z.array(speakingPaperTaskSchema),
  })
  .meta({ id: "SpeakingPaper" });

export type SpeakingPaperView = z.infer<typeof speakingPaperViewSchema>;

export const speakingTaskPreviewSchema = z
  .object({
    language: paperFields.language,
    level: paperFields.level,
    number: z.int().meta({ description: "The task's place in its paper, from 1" }),
    task: speakingPaperTaskSchema,
    taskCount: z.int(),
    title: paperFields.title,
  })
  .meta({ id: "SpeakingTaskPreview" });

export type SpeakingTaskPreview = z.infer<typeof speakingTaskPreviewSchema>;

const speakingCardSchema = z
  .object({
    instructions: z.array(z.string()).meta({ description: "In the exam's language" }),
    photos: z.array(z.object({ alt: z.string(), url: z.string() })),
    prompts: z
      .array(z.string())
      .meta({
        description: "Points to cover, questions, proposals or slides, in the exam's language",
      }),
    summary: z.string().meta({ description: "What the candidate does, in the learner's language" }),
    table: z
      .object({
        columns: z.array(z.string()),
        rows: z.array(z.array(z.string())),
        title: z.string(),
      })
      .nullable(),
    text: z.object({ body: z.string(), title: z.string() }).nullable(),
  })
  .meta({ id: "SpeakingCard" });

export type SpeakingCard = z.infer<typeof speakingCardSchema>;

export const examTaskSnapshotSchema = z.object({
  card: speakingCardSchema,
  exam: speakingExamSchema,
  level: z.enum(CEFR_LEVELS),
  task: z.string(),
});

export type ExamTaskSnapshot = z.infer<typeof examTaskSnapshotSchema>;

const speakingCriterionViewSchema = z
  .object({
    display: z
      .enum(["band", "letter", "points"])
      .meta({ description: "A band number, a letter (A best), or the points the band gives" }),
    halfBands: z.boolean(),
    key: z.string(),
    levelBand: z
      .int()
      .nullable()
      .meta({ description: "The band the scale writes for the exam's level, when it names one" }),
    levelMark: z
      .number()
      .meta({
        description:
          "The band from which an estimate reaches the exam's level: `levelBand`, or 60% of the scale where the exam passes from 60% (Goethe)",
      }),
    maxBand: z.int(),
    name: z.string().meta({ description: "The official name, in the exam's language" }),
    points: z
      .array(z.number())
      .nullable()
      .meta({ description: "The points each band gives on this task's line; null when none" }),
    sound: z
      .boolean()
      .meta({ description: "How the candidate sounds, graded for intelligibility, never accent" }),
    voiceOnly: z
      .boolean()
      .meta({
        description: "Only the candidate's voice shows it, so typed replies aren't rated on it",
      }),
  })
  .meta({ id: "SpeakingCriterion" });

export type SpeakingCriterionView = z.infer<typeof speakingCriterionViewSchema>;

export const examTaskViewSchema = z
  .object({
    ...paperFields,
    card: speakingCardSchema,
    criteria: z.array(speakingCriterionViewSchema),
    cues: z
      .array(z.object({ atSeconds: z.int(), say: z.string() }))
      .meta({
        description:
          "What to tell the voice model (as a context append) when the call has run this long, as an examiner keeps time",
      }),
    nextTask: z
      .string()
      .nullable()
      .meta({
        description: "The paper's next task's key, to open it after this one; null for the last",
      }),
    number: z.int().meta({ description: "The task's place in its paper, from 1" }),
    sectionId: uuidSchema()
      .nullable()
      .meta({ description: "The whole paper this task belongs to; null for a single task" }),
    task: speakingTaskViewSchema,
    taskCount: z.int(),
  })
  .meta({ id: "ExamSpeakingTask" });

export type ExamTaskView = z.infer<typeof examTaskViewSchema>;

const criterionGradeSchema = z.object({
  bandHigh: z.number(),
  bandLow: z.number(),
  criterion: z.string(),
  evidence: z.string(),
  tip: z.string(),
});

export const examSpeakingFeedbackSchema = z.object({
  brief: z.boolean().meta({ description: "The candidate said too little to judge well" }),
  criteria: z.array(criterionGradeSchema),
  focus: z.string().meta({ description: "The criterion to work on first" }),
  heard: z
    .boolean()
    .meta({
      description:
        "The candidate spoke rather than only typed; typed tasks have no grade on criteria only the voice shows",
    }),
  kind: z.literal("examSpeaking"),
});

export type ExamSpeakingFeedback = z.infer<typeof examSpeakingFeedbackSchema>;

const bandRangeShape = { high: z.number(), low: z.number(), max: z.number() };

const speakingEstimateSchema = z
  .discriminatedUnion("display", [
    z
      .object({ display: z.literal("band"), ...bandRangeShape })
      .meta({ description: "A band range of the scale's highest", id: "SpeakingBandEstimate" }),
    z
      .object({
        display: z.literal("letter"),
        high: z.string().meta({ description: "The letter of the range's high band; A is best" }),
        low: z.string().meta({ description: "The letter of the range's low band" }),
      })
      .meta({ description: "Goethe's letters, shown best first", id: "SpeakingLetterEstimate" }),
    z
      .object({ display: z.literal("points"), ...bandRangeShape })
      .meta({
        description: "The points the range's bands give on the task's line, of the line's most",
        id: "SpeakingPointsEstimate",
      }),
  ])
  .meta({ id: "SpeakingEstimate" });

export type SpeakingEstimate = z.infer<typeof speakingEstimateSchema>;

export const examSpeakingFeedbackViewSchema = examSpeakingFeedbackSchema
  .extend({
    criteria: z.array(
      criterionGradeSchema.extend({
        estimate: speakingEstimateSchema,
        standing: z
          .enum(["at", "near", "below"])
          .meta({
            description:
              "The estimate against the exam's level: at it, near it (only the top of its range reaches it), or below it",
          }),
      }),
    ),
  })
  .meta({ id: "ExamSpeakingFeedback" });

export type ExamSpeakingFeedbackView = z.infer<typeof examSpeakingFeedbackViewSchema>;

export const speakingSectionViewSchema = z
  .object({
    ...paperFields,
    estimate: z
      .object({
        complete: z.boolean(),
        high: z.number().nullable(),
        low: z.number().nullable(),
        total: z.number(),
        typed: z
          .boolean()
          .meta({
            description:
              "A task was answered by typing, so the lines only the voice shows have no band and the paper no points",
          }),
      })
      .meta({
        description:
          "The estimated points on the paper's own total once every task is graded and, for a mock's paper, its sitting has ended; never an official score. Until then `complete` is false and `low` and `high` are null",
      }),
    id: uuidSchema(),
    pass: speakingPassRuleSchema,
    prepMinutes: z.number(),
    prepTasks: z.array(z.string()),
    tasks: z.array(
      speakingTaskViewSchema.extend({
        conversationId: uuidSchema(),
        status: z.enum(["ready", "completed"]),
      }),
    ),
  })
  .meta({ id: "SpeakingSection" });

export type SpeakingSectionView = z.infer<typeof speakingSectionViewSchema>;
