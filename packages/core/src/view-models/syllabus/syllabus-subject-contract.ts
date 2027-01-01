import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { displayWeightSchema } from "../../exams/display-weight-contract";
import { qualifyingPartsSchema, scoreShareSchema } from "../../exams/subject-score-contract";
import { TOPIC_FREQUENCY_LEVELS } from "../../library/exams/blueprint-past-contract";
import { sharedWithSchema } from "../../plans/shared-exams-contract";

const countSchema = z.int().min(0);
const shareSchema = z.number().min(0).max(1);

const notPlannedReasonSchema = z
  .enum(["skipped", "pastBasics", "skippedBase", "known", "missing"])
  .nullable();

const syllabusChapterSchema = z
  .object({
    chapterId: uuidSchema()
      .nullable()
      .meta({
        description:
          "Its page is `GET /v1/goals/{goalId}/chapters/{chapterId}`; null while its lessons are still being written",
      }),
    far: z
      .boolean()
      .meta({
        description: "A topic whose lessons are still to be outlined beyond the current chapter",
      }),
    known: z
      .boolean()
      .meta({
        description:
          "Done only because the learner showed they know it: every lesson tested out, none studied, so it was skipped, not studied",
      }),
    lessonsDone: countSchema.meta({ description: "Studied or known" }),
    lessonsKnown: countSchema
      .optional()
      .meta({
        description:
          "Of lessonsDone, the lessons a test showed the learner already knew. Absent when zero",
      }),

    lessonsTotal: countSchema,
    plannedLessons: countSchema
      .nullable()
      .meta({
        description: "An estimate of the number of lessons for a topic before it is outlined",
      }),
    position: z
      .int()
      .min(1)
      .meta({
        description:
          "Its number in the subject, in the subject's order (the ones done first): every screen calls it Chapter 4",
      }),
    skillId: uuidSchema()
      .nullable()
      .meta({
        description:
          "A `far` topic no chapter teaches yet: its skill, whose lesson plan is `GET /v1/goals/{goalId}/skills/{skillId}/outline` (POST `.../outline/generations` writes it now). Null for a chapter, for a topic whose lessons are on the way, and for one chapters already teach (the plan writes its next chapter as the learner gets close)",
      }),
    state: z
      .enum(["done", "current", "upcoming"])
      .meta({ description: "`current` holds the plan's next lesson; at most one chapter has it" }),
    title: z.string(),
    writing: z.boolean().meta({ description: "Its lessons are still to be outlined" }),
  })
  .meta({ id: "PathSyllabusChapter" });

const syllabusTopicSchema = z
  .object({
    chapters: z.array(syllabusChapterSchema),
    frequency: z
      .enum(TOPIC_FREQUENCY_LEVELS)
      .nullable()
      .meta({
        description:
          "How often past exams asked it, from a reading of past papers or a source that counted them (the subject's `topicFrequencySource` cites the latter). Null when nothing says",
      }),
    heading: z
      .string()
      .nullable()
      .meta({
        description:
          "The heading the notice lists it under inside its subject, such as physics in ENEM's natural sciences: topics with the same heading come together, in order. Null when the subject has no headings",
      }),
    name: z.string().meta({ description: "The subject's name in the learner's language" }),
    notPlannedReason: notPlannedReasonSchema,
    status: z.enum(["studied", "known", "inProgress", "toStudy", "notPlanned"]).nullable(),
  })
  .meta({ id: "PathSyllabusTopic" });

export const pathSyllabusSubjectSchema = z
  .object({
    areas: z
      .array(z.string())
      .meta({
        description:
          "The plan's areas it gathers, as plan changes (`focusAreas`, `skipAreas`, `restoreAreas`) name them",
      }),
    chapters: z.array(syllabusChapterSchema),
    covers: z
      .array(z.string())
      .meta({
        description:
          "What it would teach, by the names of its skills in the plan's graph, in the graph's order. Set only while it's out of the plan (`notPlannedReason`) and has no `topics` or `chapters`; empty otherwise",
      }),
    displayWeight: displayWeightSchema,
    extra: z
      .boolean()
      .optional()
      .describe("Whether the subject is optional exam study outside the tested subjects."),
    group: z
      .string()
      .nullable()
      .meta({ description: "The notice's grouping, such as its basic knowledge part (P1)" }),
    imageUrl: z
      .string()
      .nullable()
      .meta({ description: "The icon of the Library course the plan teaches it with" }),
    key: z
      .string()
      .meta({ description: "Stable within the goal's syllabus, URL-safe: the subject's page" }),
    lessonsDone: countSchema.meta({
      description:
        "Its lessons the learner studied, never ones the plan set aside or they tested out of (`lessonsKnown`), so taking test-out credit back never lowers it",
    }),
    lessonsKnown: countSchema.meta({
      description:
        "Its lessons the learner skipped because they showed they know them (tested out); a miss on one of those topics brings them back to study, lowering this, never `lessonsDone`. Not part of `lessonsDone`",
    }),
    lessonsTotal: countSchema.meta({
      description:
        "The number of lessons on the path, including lessons studied and lessons already known",
    }),
    mastery: z
      .object({ answered: countSchema, correct: countSchema })
      .nullable()
      .meta({
        description:
          "An exam subject's first answers to questions never seen before that say how well it's known, once it has the few its `preparation` needs to count mastery: how many were right, of how many. Null before, while its preparation counts no mastery yet, and whenever `preparation` is null",
      }),
    matrix: z
      .array(z.string())
      .meta({
        description:
          "When the notice's syllabus for it is a skills matrix (ENEM's competencies and abilities) and its `topics` are the contents the matrix is paired with: the matrix's statements, word for word, as detail. Empty otherwise",
      }),
    name: z.string().meta({ description: "The notice's own name for it, or the module's" }),
    notPlannedReason: notPlannedReasonSchema,
    preparation: shareSchema
      .nullable()
      .meta({
        description:
          "An exam goal's preparation in this subject, on the same scale as the goal's (`GET /v1/goals/{goalId}/progress`): the goal's rule on the subject's skills and answers, with the goal's mock exams, which test every subject. The goal's preparation is its subjects' together, each counting by how much it weighs, so it never sits outside them. `mastery` says how much of it practice backs. No lesson teaches a written test (`writtenPart`), so its preparation is the share of its points the learner's latest graded answers earn, 0 before the first. A subject out of the plan (`notPlannedReason`) that the goal still counts (its basics passed or its bases skipped, the exam testing it, with a section that weighs in the goal) has it too. Null for other goals, whose subjects' progress is their lessons (`lessonsDone` and `lessonsKnown` of `lessonsTotal`), and for a subject out of the plan the goal doesn't count (`skipped` by the learner, `missing`, or weighing nothing in the goal)",
      }),
    qualifyingParts: qualifyingPartsSchema,
    questions: countSchema
      .nullable()
      .meta({ description: "Questions on it in the exam, when the notice says" }),
    share: scoreShareSchema,
    sharedWith: sharedWithSchema,
    shortName: z
      .string()
      .meta({
        description: "A short label for it, for places with little room such as a lesson's subject",
      }),
    source: z
      .enum(["notice", "plan"])
      .meta({
        description:
          "`notice`: a subject of the exam's notice. `plan`: a module of the plan, or an area the plan adds outside the notice",
      }),
    topicFrequencySource: z
      .object({ basis: z.string(), title: z.string().nullable(), url: z.string() })
      .nullable()
      .meta({
        description:
          "Where how often the exam asks this subject's topics comes from, when the notice doesn't say and a source of its past papers does: the plan leaves out the topics asked least first. `basis` says what the source counted. Null otherwise",
      }),
    topics: z.array(syllabusTopicSchema),
    topicsKnown: countSchema
      .nullable()
      .meta({
        description:
          "Topics `known` (the learner showed they know them), which aren't among the ones studied; null when the plan doesn't map topics",
      }),
    topicsStudied: countSchema
      .nullable()
      .meta({ description: "Topics `studied`; null when the plan doesn't map topics" }),
    writtenPart: z.string().optional().describe("Written section name in writtenPractice"),
  })
  .meta({ id: "PathSyllabusSubject" });
