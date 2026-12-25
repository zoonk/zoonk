import { CourseLevel } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { goalReferenceSchema } from "../../goals/goal-reference-schema";
import { skillStateCountsSchema } from "../../learner/contract";
import { chapterLessonChangeSchema } from "../../plans/chapter-lessons-contract";
import { mapSkillSchema } from "../map/map-contract";

const chapterLessonSchema = z
  .object({
    goalConnection: z
      .string()
      .nullable()
      .meta({
        description:
          "On a goal that asks one narrow question: what this lesson's skill settles in it. Set only on the lesson the learner would open next in the chapter (the `next` one, or else the first not `done`). Null otherwise",
      }),
    lessonId: uuidSchema(),
    minutes: z.int().min(0),
    plan: z
      .enum(["planned", "notPlanned"])
      .meta({
        description:
          "Whether the lesson counts in the Plan's chapter row. Every lesson counts when the goal has no plan or plans the whole chapter.",
      }),
    skillIds: z
      .array(uuidSchema())
      .meta({ description: "Skills it teaches, so tapping a skill on the map lists its lessons" }),
    state: z
      .enum(["done", "next", "upcoming"])
      .meta({
        description:
          "`next` is the lesson to open now, always a `planned` one; at most one lesson has it",
      }),
    title: z.string(),
    written: z
      .boolean()
      .meta({
        description:
          "Its screens are written, so opening it starts no writing and apps may load it ahead",
      }),
  })
  .meta({ id: "PathChapterLesson" });

const chapterCloserSchema = z
  .object({
    afterLessonId: uuidSchema().meta({ description: "The last of the lessons it closes" }),
    kind: z
      .enum(["practice", "trickster"])
      .meta({ description: "`trickster`: the fight that ends the lessons' stage" }),
    state: z
      .enum(["todo", "done", "skipped"])
      .meta({
        description:
          "`done`: finished or won. `skipped`: passed over or lost, and it can still be played",
      }),
  })
  .meta({ id: "ChapterCloser" });

export const chapterViewSchema = z
  .object({
    chapter: z.object({
      chapterId: uuidSchema(),
      level: z.enum(CourseLevel),
      position: z
        .int()
        .min(1)
        .meta({
          description:
            "Its number in `subject`, as the subject's page lists it (`SyllabusChapter.position`); its number in the plan when `subject` is null",
        }),
      state: z.enum(["done", "current", "upcoming"]),
      subject: z
        .object({
          key: z.string().meta({ description: "The subject's key in the goal's syllabus" }),
          name: z.string().meta({ description: "Its short name" }),
        })
        .nullable()
        .meta({
          description:
            "The subject or module whose page numbers it (Biologia · Chapter 4); null when the goal's subjects have no pages (a plan from one course, a language) or none lists it",
        }),
      title: z.string(),
    }),
    closers: z
      .array(chapterCloserSchema)
      .meta({
        description:
          "What closes the chapter's blocks on the plan's path, each after the lessons it closes. Empty without a plan",
      }),
    counts: skillStateCountsSchema,
    goal: goalReferenceSchema,
    lessonChange: chapterLessonChangeSchema.optional(),
    lessons: z
      .array(chapterLessonSchema)
      .meta({
        description: "The chapter's lessons in the plan's order, then the ones the plan leaves out",
      }),
    mistakes: z.object({
      open: z
        .int()
        .min(0)
        .meta({
          description:
            "Open mistakes on the chapter's skills, including today's entries; correction availability comes from the mistakes notebook and its practice capability",
        }),
    }),
    nextChapterId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The chapter the plan teaches after this one, the way on once this one is done; null for the plan's last chapter",
      }),
    skills: z.array(mapSkillSchema).meta({ description: "The chapter's map, in plan order" }),
    summaries: z
      .array(z.object({ ideas: z.array(z.string()), lessonId: uuidSchema(), title: z.string() }))
      .meta({ description: "Summary cards of the chapter's finished lessons, in lesson order" }),
    testOut: z.object({
      available: z
        .boolean()
        .meta({
          description:
            "True while the chapter's test is available: the chapter has lessons left, and the test wasn't failed today without a lesson studied in it since. A failed one becomes available again on the next learner-local day",
        }),
    }),
  })
  .meta({ id: "PathGoalChapter" });

export type ChapterView = z.infer<typeof chapterViewSchema>;
export type ChapterLessonView = ChapterView["lessons"][number];
