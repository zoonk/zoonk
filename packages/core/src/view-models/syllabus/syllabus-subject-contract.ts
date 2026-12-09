import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { displayWeightSchema } from "../../exams/display-weight-contract";
import { TOPIC_FREQUENCY_LEVELS } from "../../library/exams/blueprint-past-contract";
import { sharedWithSchema } from "../../plans/shared-exams-contract";

const countSchema = z.int().min(0);
const shareSchema = z.number().min(0).max(1);
const isoDateSchema = z.iso.date();

export const notPlannedReasonSchema = z
  .enum(["skipped", "pastBasics", "skippedBase", "known", "time", "missing"])
  .nullable()
  .meta({
    description:
      "Why it isn't in the plan: `skipped` (the learner took the subject out; `restoreAreas` with its `areas` brings it back), `pastBasics` (a subject's basics the plan starts past: the learner said they know them, or does well in the subject with harder lessons), `skippedBase` (a base the learner chose to skip; `setBaseChoices` with `learn` brings it back), `known` (the learner showed they know every skill of a phase), `time` (it doesn't fit before the deadline at the current pace), `missing` (no skill of the plan teaches it yet). Null when it's in the plan",
    id: "NotPlannedReason",
  });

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
        description:
          "A topic whose lessons aren't written yet and start after the two weeks the plan writes ahead; `plannedLessons` is about how many it will have and `nextDate` when it starts. False for every other row",
      }),
    known: z
      .boolean()
      .meta({
        description:
          "Done only because the learner showed they know it: every lesson tested out, none studied, so it was skipped, not studied",
      }),
    lessonsDone: countSchema,
    lessonsTotal: countSchema,
    nextDate: isoDateSchema
      .nullable()
      .meta({ description: "The next day the plan studies it; null once it's done" }),
    plannedLessons: z
      .int()
      .min(1)
      .nullable()
      .meta({
        description:
          "A topic's lessons the plan teaches while they aren't written yet, after its cuts and base choices. Null for a chapter, and for a topic of a plan saved before it stored them (until its next change), when the count isn't known",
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
    writing: z
      .boolean()
      .meta({
        description:
          "A topic whose lessons aren't written yet (the plan writes them two weeks ahead). One starting after those weeks is `far`; any other's lessons are on the way",
      }),
  })
  .meta({ id: "SyllabusChapter" });

const syllabusTopicSchema = z
  .object({
    chapters: z
      .array(syllabusChapterSchema)
      .meta({
        description:
          "The chapters that teach it, in the subject's order; empty when `status` is null",
      }),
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
    nextDate: isoDateSchema
      .nullable()
      .meta({ description: "When the plan studies it next; null once studied or when unknown" }),
    notPlannedReason: notPlannedReasonSchema,
    status: z
      .enum(["studied", "known", "inProgress", "toStudy", "notPlanned"])
      .nullable()
      .meta({
        description:
          "From the plan's lessons on it. `known`: the learner showed they know it (a right answer in placement or a test, or a test-out), so the plan has no lessons on it; practice still asks it, and a miss brings its lessons back. In a subject the learner took out, a topic they studied lessons of keeps `studied` (or `known`) and its `chapters`, with `notPlannedReason` `skipped`. A topic whose lessons left were set aside after missed days is out for time (`notPlannedReason` `time`): `notPlanned`, or `inProgress` with the `chapters` the learner studied of it. Null when the plan doesn't say which skills teach which topic (plans made before topics were mapped): the topic has no status then",
      }),
  })
  .meta({ id: "SyllabusTopic" });

export const syllabusSubjectSchema = z
  .object({
    areas: z
      .array(z.string())
      .meta({
        description:
          "The plan's areas it gathers, as plan changes (`focusAreas`, `skipAreas`, `restoreAreas`) name them",
      }),
    chapters: z
      .array(syllabusChapterSchema)
      .meta({
        description:
          "Every chapter of the plan in this subject: the ones done, then in the order the plan studies them next",
      }),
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
    leftOut: z
      .array(z.string())
      .default([])
      .meta({
        description:
          "The skills of a subject in the plan that the plan leaves out because they don't fit before its date (`notPlannedReason` `time` for each), by their names in the plan's graph, in the graph's order. A later date or more study time brings them back. Empty when the subject has `topics` (each topic carries its own status), when it's out of the plan as a whole (`covers` lists it then), and when everything fits",
      }),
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
        "Its size: the lessons the plan teaches in it, studied, known, to do or set aside (a plan without a date leaves out the ones the Library couldn't write), so finishing the plan reads 100%. Changing the learner's time or date changes what the plan holds, and so this; never `lessonsDone`",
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
    nextDate: isoDateSchema
      .nullable()
      .meta({ description: "The next day the plan studies it; null once done or out of the plan" }),
    notPlannedReason: notPlannedReasonSchema,
    preparation: shareSchema
      .nullable()
      .meta({
        description:
          "An exam goal's preparation in this subject, on the same scale as the goal's (`GET /v1/goals/{goalId}/preparation`): the goal's rule on the subject's skills and answers, with the goal's mock exams, which test every subject. The goal's preparation is its subjects' together, each counting by how much it weighs, so it never sits outside them. `mastery` says how much of it practice backs. A subject out of the plan (`notPlannedReason`) that the goal still counts (left out for time, its basics passed or its bases skipped, the exam testing it, with a section that weighs in the goal) has it too. Null for other goals, whose subjects' progress is their lessons (`lessonsDone` and `lessonsKnown` of `lessonsTotal`), and for a subject out of the plan the goal doesn't count (`skipped` by the learner, `missing`, or weighing nothing in the goal)",
      }),
    questions: countSchema
      .nullable()
      .meta({ description: "Questions on it in the exam, when the notice says" }),
    share: shareSchema
      .nullable()
      .meta({ description: "Its share of the exam; for a qualifying test, what passing it takes" }),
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
    topics: z
      .array(syllabusTopicSchema)
      .meta({ description: "The notice's topics in its own order; empty for modules" }),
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
  .meta({ id: "SyllabusSubject" });

const pathNotPlannedReasonSchema = z
  .enum(["skipped", "pastBasics", "skippedBase", "known", "missing"])
  .nullable();

const pathSyllabusChapterSchema = syllabusChapterSchema
  .omit({ nextDate: true })
  .extend({
    far: z
      .boolean()
      .meta({
        description: "A topic whose lessons are still to be outlined beyond the current chapter",
      }),
    plannedLessons: countSchema
      .nullable()
      .meta({
        description: "An estimate of the number of lessons for a topic before it is outlined",
      }),
    writing: z.boolean().meta({ description: "Its lessons are still to be outlined" }),
  })
  .meta({ id: "PathSyllabusChapter" });

const pathSyllabusTopicSchema = syllabusTopicSchema
  .omit({ nextDate: true })
  .extend({
    chapters: z.array(pathSyllabusChapterSchema),
    notPlannedReason: pathNotPlannedReasonSchema,
    status: z.enum(["studied", "known", "inProgress", "toStudy", "notPlanned"]).nullable(),
  })
  .meta({ id: "PathSyllabusTopic" });

export const pathSyllabusSubjectSchema = syllabusSubjectSchema
  .omit({ leftOut: true, nextDate: true })
  .extend({
    chapters: z.array(pathSyllabusChapterSchema),
    lessonsTotal: countSchema.meta({
      description:
        "The number of lessons on the path, including lessons studied and lessons already known",
    }),
    notPlannedReason: pathNotPlannedReasonSchema,
    topics: z.array(pathSyllabusTopicSchema),
  })
  .meta({ id: "PathSyllabusSubject" });
