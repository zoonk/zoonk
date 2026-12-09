import { finishPrecisionSchema } from "@zoonk/core/plans/finish-contract";
import { planPathFieldsSchema } from "@zoonk/core/plans/plan-path-view-contract";
import { notPlannedReasonSchema } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { shortPhaseSchema } from "./short-exam-plans";

const isoDateSchema = z.iso.date();

const stateSchema = z.enum(["current", "done", "upcoming"]);

const phaseKindSchema = z
  .enum(["learn", "foundations", "gaps", "practice", "finalStretch", "afterExam"])
  .meta({
    description:
      "afterExam: an exam plan that studies everything goes on after the exam with what didn't fit before it",
  });

const pathPhase = planPathFieldsSchema.shape.phases.element.shape;

const planUnitCallSchema = z.object({
  block: z
    .object({ blockId: uuidSchema(), sessionId: uuidSchema() })
    .optional()
    .meta({
      description: "The pending or active study block holding this call today, when accessible",
    }),
  characterName: z.string().optional(),
  locked: z.boolean(),
  minutes: z.int().positive().meta({ description: "Minutes the call lasts" }),
  planItemId: uuidSchema().nullable(),
  scenarioTitle: z.string().optional(),
  state: z.enum(["todo", "done", "skipped"]),
});

export const planPhaseSchema = z
  .object({
    challengeLeftOut: z
      .boolean()
      .default(false)
      .meta({
        description:
          "The phase keeps lessons but its challenge has no room before the plan's date, so it's off the calendar and the phase isn't done without it, whatever the phase's state. Another study day before the date, or a later date, brings it back; more minutes on the days the plan already has may not. A phase with nothing to study or no finished skill its challenge can ask has no challenge and is never marked",
      }),
    chapterCount: z.int().min(0),
    chapters: z
      .array(
        z
          .object({
            cells: pathPhase.chapters.element.shape.cells.optional(),
            chapterId: uuidSchema().nullable(),
            deeper: z
              .boolean()
              .meta({
                description:
                  "Its lessons go deeper into topics of an earlier phase: a plan short on time studies every phase's core first and the rest after it, in a later phase's time, so the same chapter is in both phases, here with the lessons that go deeper",
              }),
            far: z
              .boolean()
              .meta({
                description:
                  "A `writing` row starting after the two weeks the plan writes ahead: its lessons aren't on the way yet, and `plannedLessons` and `nextDate` hold how many the plan teaches (about that many) and when it starts. False for every other row",
              }),
            lessonsDone: z.int().min(0),
            lessonsTotal: z.int().min(0),
            nextDate: isoDateSchema
              .nullable()
              .meta({ description: "The first day the plan studies it; null once it's done" }),
            plannedLessons: z
              .int()
              .min(1)
              .nullable()
              .meta({
                description:
                  "A `writing` row's lessons the plan teaches, after its cuts and base choices. Null for every other row, and for one of a plan saved before it stored them (until its next change)",
              }),
            skillId: uuidSchema()
              .nullable()
              .meta({
                description:
                  "A `far` row's topic to open: its first topic no chapter teaches yet, else its first taught one. Its lesson plan is `GET /goals/{goalId}/skills/{skillId}/outline`: `ready` lists the chapters that teach it, and POST `.../outline/generations` writes an untaught one now. Null for every other row, including one whose lessons are on the way",
              }),
            skills: z
              .array(z.string())
              .meta({
                description:
                  "For a row of skills placement tested out before their lessons were written: their names in plan order, to name the row by instead of its course's title. Empty for every other row",
              }),
            state: stateSchema,
            testedOut: z
              .boolean()
              .meta({
                description:
                  "Every lesson in it was tested out (placement or a test-out), so it's done without being studied",
              }),
            title: z.string(),
            unitCall: planUnitCallSchema.optional(),
            writing: z
              .boolean()
              .meta({
                description:
                  "Skills whose lessons aren't written yet (the plan writes them two weeks ahead), grouped under their course's title (empty for the goal's own course). A `far` row starts after those weeks; any other's lessons are on the way",
              }),
          })
          .meta({ id: "PlanPhaseChaptersInner" }),
      )
      .meta({
        description:
          "Every phase's chapters in plan order. At most one chapter in the plan is `current`: the one holding the next lesson, which can be in a later phase than the current one",
      }),
    checkpoint: z
      .object({
        date: isoDateSchema
          .nullable()
          .meta({
            description:
              "The approximate phase-challenge date. Null while the challenge has no placement date. An upcoming date is at least tomorrow unless today's session holds the challenge.",
          }),
        later: z
          .boolean()
          .optional()
          .meta({ description: "The upcoming challenge is still owed and has no placement date." }),
        locked: z
          .boolean()
          .meta({
            description:
              "The challenge remains visible in the plan, but starting it requires Plus; its intro reports `locked` and `status` `plusRequired`",
          }),
        planItemId: uuidSchema()
          .nullable()
          .meta({
            description:
              "Its intro is GET /challenges/{planItemId}. Null before its plan item exists.",
          }),
        precision: finishPrecisionSchema
          .nullish()
          .meta({
            description: "The precision shared with the phase's milestone. Null without a date.",
          }),
        startable: pathPhase.checkpoint.unwrap().shape.startable.optional(),
        state: z.enum(["done", "upcoming"]),
        when: z
          .enum(["date", "nextSession", "queued"])
          .meta({
            description:
              "`date` means a challenge has an approximate date when one is available. `nextSession` means today's session holds it, or the day Today plans holds it before the session is built, so no estimate applies. A challenge tests only finished lessons, and no challenge or lesson waits for another challenge. `queued` is retained for older clients and is never returned. Always `date` once won, while locked.",
          }),
      })
      .nullable()
      .meta({
        description: "The checkpoint that closes the phase (the Trickster); null without one",
      }),
    endDate: isoDateSchema.nullable(),
    hours: z.number().min(0),
    index: z.int().min(0),
    kind: phaseKindSchema.meta({
      description: "Exam phases have no name; clients name them by kind",
    }),
    later: z
      .boolean()
      .optional()
      .meta({
        description:
          "True when some or all of this phase's work remains owed and has no placement date. Its start and end dates are null.",
      }),
    leftOut: z
      .array(z.string())
      .default([])
      .meta({
        description:
          "A `learn` phase the plan holds part of: the skills of it the plan leaves out because they don't fit before its date, by their names in the plan's graph, in the graph's order. A later date or more study time brings them back. Empty for other kinds, for a phase that's `leftOut` as a whole (`notPlannedReason` says why) and when everything fits",
      }),
    lessonShare: pathPhase.lessonShare.optional(),
    lessonsDone: z.int().min(0).meta({ description: "Its lessons the learner studied" }),
    lessonsTotal: z
      .int()
      .min(0)
      .meta({
        description:
          "Its lessons in the plan: every one but those tested out, which are off the plan",
      }),
    milestone: z.string().nullable(),
    mocks: z
      .object({
        count: z.int().min(0),
        nextDate: isoDateSchema
          .nullable()
          .meta({ description: "The day of the phase's next mock still to take" }),
        nextPlanItemId: uuidSchema().optional(),
      })
      .meta({ description: "The phase's mock exams" }),
    name: z.string(),
    notPlannedReason: notPlannedReasonSchema,
    precision: finishPrecisionSchema
      .nullish()
      .meta({ description: "The precision of the phase's end date when it is available" }),
    short: shortPhaseSchema,
    startDate: isoDateSchema.nullable(),
    state: z
      .enum(["current", "done", "leftOut", "unfinished", "upcoming"])
      .meta({
        description:
          "`current` is the earliest phase with work left. One before it is `done` once the learner finished its work, and `unfinished` while some of it was set aside (missed days the plan couldn't fit back): it isn't done, and `lessonsDone` of `lessonsTotal` is how far it got. `leftOut`: the plan holds none of its work (a date too near for its topics), and it doesn't count among the phases done",
      }),
  })
  .meta({ id: "PlanPhase" });
