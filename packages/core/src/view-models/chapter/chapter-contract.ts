import { CourseLevel } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { goalReferenceSchema } from "../../goals/goal-reference-schema";
import { skillStateCountsSchema } from "../../learner/contract";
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
      .enum(["planned", "setAside", "notPlanned"])
      .meta({
        description:
          "Where the learner's plan has it: `planned` counts in the Plan's chapter row; `setAside` still counts there but has no day, to keep the plan's date; `notPlanned` is a lesson the plan leaves out, which the learner can still study. Every lesson is `planned` when the goal has no plan or plans the whole chapter",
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
  .meta({ id: "ChapterLesson" });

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
    counts: skillStateCountsSchema,
    goal: goalReferenceSchema,
    lessons: z
      .array(chapterLessonSchema)
      .meta({ description: "The plan's lessons in this chapter" }),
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
  .meta({ id: "GoalChapter" });

export type ChapterView = z.infer<typeof chapterViewSchema>;
export type ChapterLessonView = ChapterView["lessons"][number];
