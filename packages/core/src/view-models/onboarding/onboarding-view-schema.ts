import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { examChoiceViewSchema } from "../../exams/choices/exam-choice-contract";
import { noSittingSchema } from "../../exams/notice-date-schemas";
import { countryChoiceSchema, suggestedCountriesSchema } from "../../goals/country-contract";
import { goalSchema } from "../../goals/goal-view-schema";
import {
  languageAimViewSchema,
  languageReasonViewSchema,
} from "../../language/aims/language-aim-schemas";
import { daySplitSchema, planReadinessSchema } from "../../plans/time-advice-contract";
import { PROFILE_QUESTIONS } from "../../profile/questions/profile-question-contract";
import { profileQuestionsResponseSchema } from "../../profile/questions/profile-question-view-schemas";
import {
  ONBOARDING_QUESTIONS,
  type OnboardingView,
  onboardingPlacementSchema,
} from "./onboarding-contract";

const onboardingStepSchema = z
  .enum([...ONBOARDING_QUESTIONS, ...PROFILE_QUESTIONS, "buddy", "placement", "plan"])
  .meta({ id: "OnboardingStep" });

const dateProblemSchema = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z
        .literal("passed")
        .meta({ description: "The goal's date is before the learner's today" }),
    }),
    z.object({ kind: z.literal("today").meta({ description: "The goal's date is today" }) }),
    noSittingSchema
      .unwrap()
      .extend({
        kind: z
          .literal("noSitting")
          .meta({ description: "The exam is held several times a year, none in the date's month" }),
      }),
  ])
  .nullable()
  .meta({
    description:
      "Why the goal's date can't be planned as it stands, so the `targetDate` screen asks again: always for `passed` and `today`, which no plan can be made for, and for `noSitting` until the learner answers (`closest` holds the nearest dates to pick). Null when the date can be planned",
  });

export const onboardingViewSchema = z
  .object({
    bookedExam: z
      .boolean()
      .meta({
        description:
          "True for an exam each candidate books their own day for (a test center's computer-based test, a driving test): its date is the day the learner booked, and null while they haven't booked it yet",
      }),
    contentCountry: z.object({
      defaultCountry: countryChoiceSchema
        .nullable()
        .meta({
          description: "Null for an exam: only the learner's words or pick say whose exam it is",
        }),
      suggested: suggestedCountriesSchema,
    }),
    dateProblem: dateProblemSchema,
    decidesWhatFollows: z
      .array(onboardingStepSchema)
      .meta({
        description:
          "Steps whose answer decides which goal or questions follow (a language goal's `reason`, which a certificate moves to an exam goal; an exam goal's `contentCountry` and `examChoice`; a `purpose`, which decides whether `role` follows and what it asks), answered or not, since Back reopens them. Keep the learner on these until the answer is saved; every other answer can show the next step at once while it saves",
      }),
    examChoices: z
      .array(examChoiceViewSchema)
      .meta({
        description:
          "The exam's choices (ENEM's foreign language: English or Spanish), each with its options and the learner's pick, for the `examChoice` screen. Until the learner picks, the pick is the option they stated as theirs, by its whole name (the position their goal's reading records, or a target or follow-up answer), which the server takes without asking, so `steps` has no `examChoice` screen for it; null when nothing names one. The plan studies only the picked options. Empty for other goals",
      }),
    examDays: z
      .object({
        days: z
          .array(z.iso.date())
          .min(1)
          .meta({
            description: "The sitting's days in order; the first is the plan's default date",
          }),
        estimated: z
          .boolean()
          .meta({ description: "True while the days are estimated, before the notice is out" }),
      })
      .nullable()
      .meta({
        description:
          "The days of the exam's next sitting, for the `targetDate` screen to lead with, when the exam has a public calendar (a goal started from a public exam course, or an exam goal whose notice is public); null for other goals and for a booked exam, whose day is the learner's booking",
      }),
    examSubjects: z
      .array(
        z.object({
          name: z.string().meta({ description: "The notice's name, which `knownSubjects` sends" }),
          shortName: z
            .string()
            .nullable()
            .meta({ description: "What learners call it when the notice's name is long" }),
        }),
      )
      .meta({
        description:
          "An exam's subjects from its stored notice, with only the options of its choices the learner picked; empty for other goals",
      }),
    firstLesson: z
      .object({
        id: uuidSchema().meta({ description: "Open it at GET /v1/library/lessons/{lessonId}" }),
        status: z
          .enum(["done", "ready", "stopped", "writing"])
          .meta({
            description:
              "`stopped` when the lesson failed or was set aside; `writing` while its content is pending or being written until every screen, mark, icon and picture is in; `ready` once the learner can start it; `done` once they finished it. `done` outranks the run's `firstLessonReady`, which a reconnected stream replays after the lesson is done",
          }),
        title: z.string(),
      })
      .nullable()
      .meta({
        description:
          "A learn goal's first lesson, picked and written while the plan is still being built, so the learner can start it before the plan is ready. The goal's run reports it live (`writeFirstLesson`, then `firstLessonReady`); this read is the truth after a reconnect. Null until it's picked, and for goals whose first lesson comes from the plan",
      }),
    followUps: z
      .array(z.string())
      .meta({
        description: "Questions asked about an unusual goal, answered on the `followUps` screen",
      }),
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run writing the goal's curriculum, followed live at `GET /v1/generations/{generationId}/events`; null until it starts",
      }),
    goal: goalSchema,
    goalIds: z
      .array(uuidSchema())
      .meta({ description: "Goals created in the same onboarding, which share the day's time" }),
    languageAim: languageAimViewSchema
      .extend({
        reasons: z
          .array(languageReasonViewSchema)
          .meta({
            description:
              "The `reason` question's choices, in order, each with the level it aims for and its hours from scratch",
          }),
      })
      .nullable()
      .meta({
        description:
          "Language goals only: the `reason` question's choices, and the aim the `schedule` screen shows with the aims to change it to, which a plan change `setAim` applies. Null for other goals",
      }),
    libraryCourse: z
      .object({
        brandSlug: z.string(),
        chapterCount: z.int(),
        courseId: uuidSchema().meta({ description: "Open it at GET /v1/courses/{courseId}" }),
        courseSlug: z.string(),
        title: z.string(),
      })
      .nullable()
      .meta({
        description:
          "A published Library course that teaches the goal, searched again once every question is answered",
      }),
    placement: onboardingPlacementSchema.nullable(),
    planReadiness: planReadinessSchema.meta({
      description:
        "Whether the plan can answer the time question yet, as the time answers (`POST /goals/{goalId}/plan/time-to-cover` and `time-advice`) say it: the `schedule` screen opens on the plan's wait while `ready` is false (the notice reading's while `readingNotice` is true) and on the question once it's true, so it never switches screens before the plan's first answer. Those answers say when it changes",
    }),
    planRevealed: z
      .boolean()
      .meta({
        description:
          "The learner pressed the plan reveal's action (`POST /goals/{goalId}/plan-reveal/views`). While false, `GET /me/onboarding-resume` brings the goal back and Today answers `preparing`, and a reveal the learner's own tap opened plays its moment once; a reveal opened at launch, again or by Back shows its end state",
      }),
    profile: profileQuestionsResponseSchema,
    quickTestMinutes: z
      .int()
      .positive()
      .meta({
        description:
          "About how long the level question's quick test (\"Not sure\") takes: a language goal's level test, or another goal's placement",
      }),
    recommendedMinutes: z
      .int()
      .positive()
      .meta({
        description:
          "The daily minutes the time question picks first: the time a day picked on a course's page when the goal started there, otherwise from how big the goal is and how soon its or its exam's date is. Only a starting pick; the plan says what that time covers",
      }),
    startsOnRecommended: z
      .boolean()
      .meta({
        description:
          "Whether the time question opens on recommendedMinutes instead of the plan's suggestion, which keeps its suggested mark and coverage.",
      }),
    steps: z
      .array(onboardingStepSchema)
      .meta({
        description:
          "The screens still ahead, in order, always ending with the plan. `dateProblem` says why `targetDate` is back after an answer",
      }),
    timeChoices: z
      .array(z.object({ minutes: z.int().positive(), split: daySplitSchema }))
      .meta({
        description:
          "The daily times the time question offers, in order, `recommendedMinutes` among them, each with how it splits among the goals typed together",
      }),
    warmUp: z
      .object({
        id: uuidSchema().meta({
          description: "Read its cards at GET /v1/warm-ups/{warmUpId} once `ready`",
        }),
        status: z
          .enum(["ready", "writing"])
          .meta({
            description:
              "`writing` once a run claimed the deck: open a wait on the quiz with a card skeleton and fill it when the run's `warmUpReady` names this deck. `ready` once its cards can be read",
          }),
      })
      .nullable()
      .meta({
        description:
          "The goal's quiz deck for its waits. Null when none is coming (a private goal, or a deck that failed): open a wait on its progress. A deck that fails while a wait shows its skeleton turns the wait to its progress, the one switch it makes by itself",
      }),
  })
  .meta({ id: "Onboarding" }) satisfies z.ZodType<OnboardingView>;
