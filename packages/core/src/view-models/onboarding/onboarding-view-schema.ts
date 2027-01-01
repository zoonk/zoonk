import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { examChoiceViewSchema } from "../../exams/choices/exam-choice-contract";
import { noSittingSchema } from "../../exams/notice-date-schemas";
import { countryChoiceSchema, suggestedCountriesSchema } from "../../goals/country-contract";
import { pathGoalSchema } from "../../goals/goal-view-schema";
import { instrumentChoiceSchema } from "../../goals/instrument-choice-contract";
import {
  languageAimViewSchema,
  languageReasonViewSchema,
} from "../../language/aims/language-aim-schemas";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { onboardingMissionsSchema } from "../../onboarding-missions/onboarding-missions-contract";
import { PROFILE_QUESTIONS } from "../../profile/questions/profile-question-rules";
import { profileQuestionsResponseSchema } from "../../profile/questions/profile-question-view-schemas";
import {
  ONBOARDING_QUESTIONS,
  type OnboardingFirstLesson,
  type OnboardingView,
} from "./onboarding-contract";
import { onboardingGuideSchema } from "./onboarding-guide-contract";
import { onboardingPlacementSchema } from "./onboarding-placement-contract";

const planReadinessSchema = z.object({ readingNotice: z.boolean(), ready: z.boolean() });

const onboardingStepSchema = z
  .enum([...ONBOARDING_QUESTIONS, ...PROFILE_QUESTIONS, "buddy", "placement", "plan"])
  .meta({ id: "PathOnboardingStep" });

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
      "Why the goal's date can't be planned as it stands, so the `targetDate` screen asks again: `noSitting` until the learner answers (`closest` holds the nearest dates to pick). Null when the date can be planned, and also when it passed or is today: `steps` asks for `targetDate` again then",
  });

export const onboardingFirstLessonSchema = z
  .object({
    id: uuidSchema().meta({ description: "Open it at GET /v1/library/lessons/{lessonId}" }),
    line: z
      .string()
      .nullable()
      .meta({
        description:
          "What the lesson is about, in a sentence that makes someone want to open it; null while only its title is known",
      }),
    minutes: z.int().positive().meta({ description: "How long the lesson takes" }),
    picture: lessonIconSchema,
    status: z
      .enum(["done", "ready", "stopped", "writing"])
      .meta({
        description:
          "`stopped` when the lesson failed, was set aside or nobody is writing it, such as a guest's that nobody was let write (`guide.lesson.hold`); `writing` while its content is pending or being written until every screen, mark, icon and picture is in; `ready` once the learner can start it; `done` once they finished it. `done` outranks the run's `firstLessonReady`, which a reconnected stream replays after the lesson is done",
      }),
    title: z.string(),
  })
  .meta({ id: "OnboardingFirstLesson" }) satisfies z.ZodType<OnboardingFirstLesson>;

export const onboardingViewSchema = z
  .object({
    bookedExam: z
      .boolean()
      .meta({
        description:
          "True for an exam each candidate books their own day for (a test center's computer-based test, a driving test): its date is the day the learner booked, and null while they haven't booked it yet",
      }),
    canTailor: z
      .boolean()
      .meta({
        description:
          "Whether `tailor=true` lists anything besides the plan: setup questions or a test this goal still has, before or after the plan was seen",
      }),
    contentCountry: z.object({
      defaultCountry: countryChoiceSchema
        .nullable()
        .meta({
          description: "Null for an exam: only the learner's words or pick say whose exam it is",
        }),
      picked: countryChoiceSchema
        .nullable()
        .meta({
          description:
            "The country explicitly chosen for this course or exam, null after Skip or without a selection",
        }),
      suggested: suggestedCountriesSchema,
    }),
    dateProblem: dateProblemSchema,
    decidesWhatFollows: z
      .array(onboardingStepSchema)
      .meta({
        description:
          "Steps whose answer decides which goal or questions follow (a language goal's `reason`, which a certificate moves to an exam goal; an exam goal's `contentCountry` and `examChoice`, and its `target` when the exam is for a job), answered or not, since Back reopens them. Keep the learner on these until the answer is saved; every other answer can show the next step at once while it saves",
      }),
    examChoices: z
      .array(examChoiceViewSchema)
      .meta({
        description:
          "The exam's choices (ENEM's foreign language: English or Spanish), each with its options and the learner's pick, for the `examChoice` screen. Until the learner picks, the pick is the option they stated as theirs, by its whole name (the position their goal's reading records, or a target or follow-up answer), which the server takes without asking, so `steps` has no `examChoice` screen for it; null when nothing names one. The plan studies only the picked options. An exam known here for several jobs, phases or papers, when nothing says which is the learner's, asks that first: a choice named after the exam. Empty for other goals",
      }),
    examDays: z
      .object({
        choices: z
          .array(z.iso.date())
          .meta({
            description:
              "The first day of each sitting still open for registration, in order, for the learner to pick theirs when the exam is held on several dates; empty when there is one to confirm",
          }),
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
    examJobs: z
      .array(z.string())
      .meta({
        description:
          "The jobs of the exam's selection whose subjects are known, for the `target` screen to list when the exam is for a job. A pick is sent as `target`, and so is the name of any other job, typed. With any listed, offer no way to skip the question. Empty for other goals",
      }),
    examSubjects: z
      .array(
        z.object({
          name: z.string().meta({ description: "The notice's name, which `knownSubjects` sends" }),
          questions: z
            .int()
            .positive()
            .nullable()
            .meta({
              description: "How many questions the notice says it has; null when it doesn't say",
            }),
          shortName: z
            .string()
            .nullable()
            .meta({ description: "What learners call it when the notice's name is long" }),
        }),
      )
      .meta({
        description:
          "An exam's subjects from its stored notice, in its order, with only the options of its choices the learner picked; empty for other goals",
      }),
    firstLesson: onboardingFirstLessonSchema
      .nullable()
      .meta({
        description:
          "The first lesson of a learn, exam or language goal, which its plan starts with. It's picked when the goal is created if the Library has it written, else by the goal's run, so the learner can start it before the plan is shown. The run reports it live (`writeFirstLesson`, then `firstLessonReady`); this read is the truth after a reconnect. Once the learner starts it, no later plan replaces it. Null until it's picked",
      }),
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run writing the goal's curriculum, followed live at `GET /v1/generations/{generationId}/events`; null until it starts",
      }),
    goal: pathGoalSchema,
    goalIds: z.array(uuidSchema()).meta({ description: "Goals created in the same onboarding" }),
    guide: onboardingGuideSchema,
    instrument: instrumentChoiceSchema
      .nullable()
      .meta({
        description:
          "The instrument the goal teaches to play; null for other goals. Its `level` question asks how much the learner plays already and takes `none`, `basic` (a little) or `intermediate` (whole songs), with no test",
      }),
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
      .meta({ description: "The language goal’s aim and the choices for the reason question" }),
    onboardingMissions: onboardingMissionsSchema
      .nullable()
      .optional()
      .meta({
        description:
          "Only on an answer's response. Null unless the answer finished a mission. Absent on GET",
      }),
    placement: onboardingPlacementSchema.nullable(),
    planReadiness: planReadinessSchema.meta({
      description:
        "Whether the plan is ready, with the lesson it opens on known, and whether the exam notice is being read",
    }),
    planRevealed: z
      .boolean()
      .meta({
        description:
          "The learner pressed the plan reveal's action (`POST /goals/{goalId}/plan-reveal/views`). While false, `GET /me/onboarding-resume` brings the goal back and Learn answers `preparing`, and a reveal the learner's own tap opened plays its moment once; a reveal opened at launch, again or by Back shows its end state",
      }),
    profile: profileQuestionsResponseSchema,
    quickTestMinutes: z
      .int()
      .positive()
      .meta({
        description:
          "About how long the level question's quick test (\"Not sure\") takes: a language goal's level test, or another goal's placement",
      }),
    required: z
      .array(onboardingStepSchema)
      .meta({
        description:
          "The steps ahead that lesson 1 and the plan wait for: an exam's country, its job (`target`), a choice that makes up the whole exam, a date that has passed. They have no skip, except the job, for a learner who doesn't know it yet",
      }),
    steps: z
      .array(onboardingStepSchema)
      .meta({
        description:
          "The screens still ahead, in order, always ending with the plan: the buddy on a first goal, then the required steps, then the optional ones. Once the learner started `firstLesson` or put the questions off, only the required steps and the plan, unless `tailor=true` asked for every one. `dateProblem` says why `targetDate` is back after an answer",
      }),
  })
  .meta({ id: "PathOnboarding" }) satisfies z.ZodType<OnboardingView>;
